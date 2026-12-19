/*
Copyright 2026.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	// Import all Kubernetes client auth plugins (e.g. Azure, GCP, OIDC, etc.)
	// to ensure that exec-entrypoint and run can make use of them.
	_ "k8s.io/client-go/plugin/pkg/client/auth"

	authenticationv1 "k8s.io/api/authentication/v1"
	apiextensionsv1 "k8s.io/apiextensions-apiserver/pkg/apis/apiextensions/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	utilruntime "k8s.io/apimachinery/pkg/util/runtime"
	clientgoscheme "k8s.io/client-go/kubernetes/scheme"
	"k8s.io/client-go/rest"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/healthz"
	"sigs.k8s.io/controller-runtime/pkg/log/zap"
	"sigs.k8s.io/controller-runtime/pkg/metrics/filters"
	metricsserver "sigs.k8s.io/controller-runtime/pkg/metrics/server"
	"sigs.k8s.io/controller-runtime/pkg/webhook"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	networkv1beta1 "hypersurgery.dev/subnet-operator/api/v1beta1"
	"hypersurgery.dev/subnet-operator/internal/allocator"
	"hypersurgery.dev/subnet-operator/internal/audit"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	azurecloud "hypersurgery.dev/subnet-operator/internal/cloud/azure"
	gcpcloud "hypersurgery.dev/subnet-operator/internal/cloud/gcp"
	"hypersurgery.dev/subnet-operator/internal/controller"
	"hypersurgery.dev/subnet-operator/internal/crdversions"
	"hypersurgery.dev/subnet-operator/internal/inventory"
	"hypersurgery.dev/subnet-operator/internal/metrics"
	"hypersurgery.dev/subnet-operator/internal/migration"
	"hypersurgery.dev/subnet-operator/internal/provider"
	webhookv1 "hypersurgery.dev/subnet-operator/internal/webhook/v1"
	// +kubebuilder:scaffold:imports
)

var (
	scheme   = runtime.NewScheme()
	setupLog = ctrl.Log.WithName("setup")
)

func init() {
	utilruntime.Must(clientgoscheme.AddToScheme(scheme))
	// The operator records Events on its own CRDs when it migrates their storage version.
	utilruntime.Must(apiextensionsv1.AddToScheme(scheme))

	utilruntime.Must(networkv1.AddToScheme(scheme))
	// v1beta1 is still served; the conversion webhook needs both versions in the scheme.
	utilruntime.Must(networkv1beta1.AddToScheme(scheme))
	// +kubebuilder:scaffold:scheme
}

// nolint:gocyclo
func main() {
	// `manager migrate-manifests` rewrites aws.hypersurgery/v1alpha1 manifests for the new
	// group, from stdin to stdout, with the mapping 0.8's in-cluster migration used.
	if len(os.Args) > 1 && os.Args[1] == "migrate-manifests" {
		os.Exit(migrateManifests(os.Args[2:]))
	}
	// `manager azure-orphaned-entries` lists the ownership entries on Azure virtual networks
	// whose subnet does not exist. It reads, and removes nothing (azure_orphaned.go).
	if len(os.Args) > 1 && os.Args[1] == orphanedEntriesName {
		os.Exit(azureOrphanedEntries(os.Args[2:]))
	}

	var metricsAddr string
	var metricsCertPath, metricsCertName, metricsCertKey string
	var webhookCertPath, webhookCertName, webhookCertKey string
	var crdConversion, conversionService, conversionCASecret string
	var webhookPort int
	var discoveryConcurrency int
	var providerNames string
	var awsEventsQueueURL string
	var awsEventsDebounce time.Duration
	var gcpEventsSubscription string
	var gcpEventsDebounce time.Duration
	var azureEventsQueueURL string
	var azureEventsDebounce time.Duration
	var azureCloud string
	var azureAuthorityHost string
	var auditSink string
	var enableWrites bool
	var forbiddenCIDRs string
	var enableWebhooks bool
	var enableLeaderElection bool
	var probeAddr string
	var secureMetrics bool
	var enableHTTP2 bool
	var tlsOpts []func(*tls.Config)
	flag.StringVar(&metricsAddr, "metrics-bind-address", "0", "The address the metrics endpoint binds to. "+
		"Use :8443 for HTTPS or :8080 for HTTP, or leave as 0 to disable the metrics service.")
	flag.StringVar(&probeAddr, "health-probe-bind-address", ":8081", "The address the probe endpoint binds to.")
	flag.BoolVar(&enableLeaderElection, "leader-elect", false,
		"Enable leader election for controller manager. "+
			"Enabling this will ensure there is only one active controller manager.")
	// The defaults are client-go's. They are flags because they trade two things against each
	// other: a short lease means a crashed leader is replaced quickly, and it also means more
	// writes to the API server and a leader that loses its lease on a slow API call.
	var leaseDuration, renewDeadline, retryPeriod time.Duration
	flag.DurationVar(&leaseDuration, "leader-elect-lease-duration", 15*time.Second,
		"How long a standby waits before taking over from a leader that has stopped renewing, "+
			"for example because it crashed. A leader that stops cleanly hands the lease over at once.")
	flag.DurationVar(&renewDeadline, "leader-elect-renew-deadline", 10*time.Second,
		"How long the leader keeps retrying a renewal before it gives up leadership.")
	flag.DurationVar(&retryPeriod, "leader-elect-retry-period", 2*time.Second,
		"How often candidates and the leader act on the lease.")
	flag.BoolVar(&secureMetrics, "metrics-secure", true,
		"If set, the metrics endpoint is served securely via HTTPS. Use --metrics-secure=false to use HTTP instead.")
	flag.StringVar(&webhookCertPath, "webhook-cert-path", "", "The directory that contains the webhook certificate.")
	flag.StringVar(&webhookCertName, "webhook-cert-name", "tls.crt", "The name of the webhook certificate file.")
	flag.StringVar(&webhookCertKey, "webhook-cert-key", "tls.key", "The name of the webhook key file.")
	flag.IntVar(&webhookPort, "webhook-port", 9443, "Port the webhook server listens on. "+
		"Defaults to 9443. Set -1 to disable the webhook server.")
	flag.IntVar(&discoveryConcurrency, "discovery-concurrency", 4,
		"Number of account/region pairs discovered in parallel, across all NetworkScopes and providers.")
	flag.StringVar(&providerNames, "providers", "aws",
		"Comma-separated list of the clouds the operator runs with ("+strings.Join(knownProviders(), ", ")+"). "+
			"A NetworkScope of any other provider is reported as not enabled and not synced.")
	flag.StringVar(&awsEventsQueueURL, "aws-events-queue-url", "",
		"AWS: SQS queue fed by EventBridge with EC2 change events. When set, changed accounts/regions are "+
			"resynced within seconds instead of waiting for the resync interval.")
	flag.DurationVar(&awsEventsDebounce, "aws-events-debounce", 10*time.Second,
		"AWS: how long EC2 change events are collected before the affected accounts/regions are resynced.")
	flag.StringVar(&gcpEventsSubscription, "gcp-events-subscription", "",
		"GCP: Pub/Sub subscription (projects/<project>/subscriptions/<name>) a log sink fills with the audit log "+
			"entries of network changes. When set, changed projects/regions are resynced within seconds instead of "+
			"waiting for the resync interval.")
	flag.DurationVar(&gcpEventsDebounce, "gcp-events-debounce", 10*time.Second,
		"GCP: how long audit log events are collected before the affected projects/regions are resynced.")
	flag.StringVar(&azureEventsQueueURL, "azure-events-queue-url", "",
		"Azure: Storage queue (https://<account>.queue.core.windows.net/<queue>) an Event Grid subscription fills "+
			"with the resource events of virtual networks, read as the operator's own identity. When set, changed "+
			"subscriptions/locations are resynced within seconds instead of waiting for the resync interval.")
	flag.DurationVar(&azureEventsDebounce, "azure-events-debounce", 10*time.Second,
		"Azure: how long resource events are collected before the affected subscriptions/locations are resynced.")
	flag.StringVar(&azureCloud, "azure-cloud", "AzurePublic",
		"Azure: the cloud whose Resource Manager and Microsoft Entra ID the operator talks to: AzurePublic, "+
			"AzureUSGovernment or AzureChina.")
	flag.StringVar(&azureAuthorityHost, "azure-authority-host", "",
		"Azure: replaces the cloud's Microsoft Entra authority host (https://login.microsoftonline.com/ in "+
			"AzurePublic) for the operator's own identity and every account's.")
	// Deprecated in 0.9, removed in 1.0: refused, naming the replacement.
	removed := registerRemovedFlags(flag.CommandLine)
	flag.StringVar(&auditSink, "audit-sink", audit.ModeStdout,
		"Where the audit trail goes: 'stdout' writes one JSON line per import, allocation and policy "+
			"decision to stdout, apart from the operational log on stderr; 'off' writes none. "+
			"The fields are documented in docs/audit.md.")
	flag.BoolVar(&enableWrites, "enable-writes", false,
		"Allow SubnetClaims in Create mode to create subnets (AWS subnets, GCP subnetworks). "+
			"Off by default: the operator is read-only.")
	flag.StringVar(&forbiddenCIDRs, "forbidden-cidrs", "",
		"Comma-separated IPv4 ranges no SubnetClaim is ever given a CIDR from, whatever is free there, e.g. "+
			allocator.SharedAddressSpace+", which Tailscale and carrier-grade NAT use, for a VPC a VPN routes. "+
			"Empty or 'none' (the default) forbids nothing. Reservations made before a range was forbidden stay.")
	flag.BoolVar(&enableWebhooks, "enable-webhooks", true,
		"Serve the admission webhooks. They need a serving certificate and stay off without one.")
	flag.StringVar(&crdConversion, "crd-conversion", crdversions.ConversionUnmanaged,
		"How the API server converts between the served versions of the operator's CRDs: 'webhook' points "+
			"their conversion at the operator's webhook (the Service --conversion-webhook-service names, with the CA "+
			"in ca.crt next to the webhook certificate), 'none' leaves it to the API server, and empty leaves the CRDs "+
			"as they were installed. The operator sets it once nothing is stored at v1beta1 any more, and "+
			"'webhook' falls back to 'none' while the webhooks are not served.")
	flag.StringVar(&conversionService, "conversion-webhook-service", "",
		"namespace/name of the Service in front of the webhook server, for --crd-conversion=webhook.")
	flag.StringVar(&conversionCASecret, "conversion-ca-secret", "",
		"namespace/name of the Secret the webhook certificate is mounted from, for --crd-conversion=webhook. The "+
			"operator watches its ca.crt, so a renewed CA is in the CRDs before the kubelet has refreshed the mounted "+
			"certificate of any replica. Empty reads ca.crt from the mounted file only, once a minute.")
	flag.StringVar(&metricsCertPath, "metrics-cert-path", "",
		"The directory that contains the metrics server certificate.")
	flag.StringVar(&metricsCertName, "metrics-cert-name", "tls.crt", "The name of the metrics server certificate file.")
	flag.StringVar(&metricsCertKey, "metrics-cert-key", "tls.key", "The name of the metrics server key file.")
	flag.BoolVar(&enableHTTP2, "enable-http2", false,
		"If set, HTTP/2 will be enabled for the metrics and webhook servers")
	opts := zap.Options{
		Development: true,
	}
	opts.BindFlags(flag.CommandLine)
	describeEnv(flag.CommandLine, envFlags)
	flag.Parse()

	ctrl.SetLogger(zap.New(zap.UseFlagOptions(&opts)))

	if err := removed.check(os.Getenv); err != nil {
		setupLog.Error(err, "Removed settings are used; replace them and start again")
		os.Exit(1)
	}
	// Under OLM the manager gets environment variables but no arguments; a flag wins over them.
	settings, err := applyEnv(flag.CommandLine, envFlags, os.Getenv)
	if err != nil {
		setupLog.Error(err, "Invalid setting in the environment")
		os.Exit(1)
	}
	for _, s := range settings {
		setupLog.Info("Setting", "flag", "--"+s.flag, "value", s.value, "source", s.source, "env", s.env)
		if s.ignored {
			setupLog.Info("The environment variable is set too, and ignored: the flag wins", "env", s.env,
				"flag", "--"+s.flag)
		}
	}
	// "none" too, since an empty environment variable counts as unset.
	if forbiddenCIDRs == "none" {
		forbiddenCIDRs = ""
	}
	forbidden, err := allocator.ParseForbidden(strings.Split(forbiddenCIDRs, ","))
	if err != nil {
		setupLog.Error(err, "Invalid --forbidden-cidrs")
		os.Exit(1)
	}
	// After the environment was applied: the cloud and the authority host may come from it.
	azureCloudConfig, err := azureEndpoints(azureCloud, azureAuthorityHost)
	if err != nil {
		setupLog.Error(err, "Invalid Azure settings")
		os.Exit(1)
	}

	// if the enable-http2 flag is false (the default), http/2 should be disabled
	// due to its vulnerabilities. More specifically, disabling http/2 will
	// prevent from being vulnerable to the HTTP/2 Stream Cancellation and
	// Rapid Reset CVEs. For more information see:
	// - https://github.com/advisories/GHSA-qppj-fm5r-hxr3
	// - https://github.com/advisories/GHSA-4374-p667-p6c8
	disableHTTP2 := func(c *tls.Config) {
		setupLog.Info("Disabling HTTP/2")
		c.NextProtos = []string{"http/1.1"}
	}

	if !enableHTTP2 {
		tlsOpts = append(tlsOpts, disableHTTP2)
	}

	// Initial webhook TLS options
	webhookTLSOpts := tlsOpts
	webhookServerOptions := webhook.Options{
		TLSOpts: webhookTLSOpts,
		Port:    webhookPort,
	}

	if len(webhookCertPath) > 0 && enableWebhooks {
		if !webhookv1.CertificateAvailable(webhookCertPath, webhookCertName) {
			setupLog.Error(errors.New("no certificate at the configured path"),
				"The webhook certificate is missing; start with --enable-webhooks=false to run without it",
				"webhook-cert-path", webhookCertPath, "webhook-cert-name", webhookCertName)
			os.Exit(1)
		}
	}
	if len(webhookCertPath) > 0 {
		setupLog.Info("Initializing webhook certificate watcher using provided certificates",
			"webhook-cert-path", webhookCertPath, "webhook-cert-name", webhookCertName, "webhook-cert-key", webhookCertKey)

		webhookServerOptions.CertDir = webhookCertPath
		webhookServerOptions.CertName = webhookCertName
		webhookServerOptions.KeyName = webhookCertKey
	}

	webhookServer := webhook.NewServer(webhookServerOptions)

	// Metrics endpoint is enabled in 'config/default/kustomization.yaml'. The Metrics options configure the server.
	// More info:
	// - https://pkg.go.dev/sigs.k8s.io/controller-runtime@v0.25.0/pkg/metrics/server
	// - https://book.kubebuilder.io/reference/metrics.html
	metricsServerOptions := metricsserver.Options{
		BindAddress:   metricsAddr,
		SecureServing: secureMetrics,
		TLSOpts:       tlsOpts,
	}

	if secureMetrics {
		// FilterProvider is used to protect the metrics endpoint with authn/authz.
		// These configurations ensure that only authorized users and service accounts
		// can access the metrics endpoint. The RBAC are configured in 'config/rbac/kustomization.yaml'. More info:
		// https://pkg.go.dev/sigs.k8s.io/controller-runtime@v0.25.0/pkg/metrics/filters#WithAuthenticationAndAuthorization
		metricsServerOptions.FilterProvider = filters.WithAuthenticationAndAuthorization
	}

	// If the certificate is not specified, controller-runtime will automatically
	// generate self-signed certificates for the metrics server. While convenient for development and testing,
	// this setup is not recommended for production.
	//
	// TODO(user): If you enable certManager, uncomment the following lines:
	// - [METRICS-WITH-CERTS] at config/default/kustomization.yaml to generate and use certificates
	// managed by cert-manager for the metrics server.
	// - [PROMETHEUS-WITH-CERTS] at config/prometheus/kustomization.yaml for TLS certification.
	if len(metricsCertPath) > 0 {
		setupLog.Info("Initializing metrics certificate watcher using provided certificates",
			"metrics-cert-path", metricsCertPath, "metrics-cert-name", metricsCertName, "metrics-cert-key", metricsCertKey)

		metricsServerOptions.CertDir = metricsCertPath
		metricsServerOptions.CertName = metricsCertName
		metricsServerOptions.KeyName = metricsCertKey
	}

	if err := validLeaseTimings(leaseDuration, renewDeadline, retryPeriod); err != nil {
		setupLog.Error(err, "Invalid leader election timings")
		os.Exit(1)
	}

	cfg := ctrl.GetConfigOrDie()

	// 0.8 migrated aws.hypersurgery/v1alpha1 objects into network.hypersurgery.dev; this release
	// neither serves nor migrates that group. An old object 0.8 never got to would be ignored —
	// a claim's reservations handed out again — so while one exists the operator runs without
	// its controllers and webhooks, not ready, and says why (runBlocked).
	guard := &migration.Guard{Client: uncachedClient(cfg)}
	checkCtx, cancelCheck := context.WithTimeout(context.Background(), 30*time.Second)
	blocked := !guard.Check(checkCtx)
	cancelCheck()

	options := ctrl.Options{
		Scheme:                 scheme,
		Metrics:                metricsServerOptions,
		WebhookServer:          webhookServer,
		HealthProbeBindAddress: probeAddr,
		LeaderElection:         enableLeaderElection,
		LeaderElectionID:       "1095b947.hypersurgery",
		LeaseDuration:          &leaseDuration,
		RenewDeadline:          &renewDeadline,
		RetryPeriod:            &retryPeriod,
		// A leader that is stopped — a drain, a rollout, a scale-down — gives the lease up on
		// the way out, so the standby takes over within a retry period instead of waiting out
		// the whole lease. That is only safe if nothing keeps working after the manager stops,
		// and nothing does: every piece of work, the SQS poller included, is a runnable of the
		// manager, and main returns as soon as Start does. The manager also waits for in-flight
		// reconciles before it releases, so two leaders never reconcile at once.
		LeaderElectionReleaseOnCancel: true,
	}
	if blocked {
		os.Exit(runBlocked(cfg, options, guard))
	}

	mgr, err := ctrl.NewManager(cfg, options)
	if err != nil {
		setupLog.Error(err, "Failed to start manager")
		os.Exit(1)
	}
	// Keeps hs_migration_pending_objects current, and warns about an old object applied later.
	if err := mgr.Add(&migration.Watcher{Client: mgr.GetAPIReader(),
		Recorder: mgr.GetEventRecorder("network.hypersurgery.dev/migration")}); err != nil {
		setupLog.Error(err, "Failed to add the check for unmigrated objects")
		os.Exit(1)
	}

	// An unusable audit sink stops the operator rather than letting it run believing it keeps
	// a record: the whole point of the trail is that it is there when somebody asks.
	auditor, err := audit.New(auditSink)
	if err != nil {
		setupLog.Error(err, "Failed to configure the audit sink")
		os.Exit(1)
	}
	if auditSink != audit.ModeOff {
		setupLog.Info("Writing the audit trail", "sink", auditSink)
	}

	// The webhooks refuse objects the controllers would only be able to complain about in a
	// status later, and they are what records who created a claim or an import, so the
	// controllers need to know whether they run. The webhook server needs a serving
	// certificate, so a manager that was never given one — the plain kustomize install, or
	// "make run" on a laptop — reports that admission checks are off and carries on taking
	// inventory. Being told where the certificate is and not finding it there is a different
	// matter, and fatal.
	if enableWebhooks && webhookCertPath == "" &&
		!webhookv1.CertificateAvailable("", webhookCertName) {
		setupLog.Info("No webhook certificate found, so the admission webhooks stay off; "+
			"the controllers still check everything they always did",
			"dir", webhookv1.DefaultCertDir, "cert", webhookCertName)
		enableWebhooks = false
	}

	// After an upgrade from 0.9, objects stored as v1beta1 are rewritten at v1, and the CRDs'
	// conversion is pointed at the webhook once nothing needs it for the operator's own reads.
	upgrader, err := crdUpgrader(cfg, mgr, crdConversion, conversionService, conversionCASecret, enableWebhooks,
		webhookCertPath)
	if err != nil {
		setupLog.Error(err, "Invalid CRD conversion settings")
		os.Exit(1)
	}
	// On every replica, not only the leader: the one that takes the lease while a certificate
	// is being renewed has to have read the previous CA itself to keep it in the CRDs.
	if upgrader.Authorities != nil {
		if err := mgr.Add(upgrader.Authorities); err != nil {
			setupLog.Error(err, "Failed to add the reader of the webhook certificate's CA")
			os.Exit(1)
		}
	}
	if err := mgr.Add(upgrader); err != nil {
		setupLog.Error(err, "Failed to add the CRD version migration")
		os.Exit(1)
	}

	// The auto-import policy creates imports as the operator; saying so on the import needs
	// the name the API server knows the operator by.
	identity := whoAmI(mgr.GetConfig())

	providers, err := newProviders(context.Background(), providerNames, providerConfig{
		aws: awscloud.Options{
			EventsQueueURL: awsEventsQueueURL,
			EventsDebounce: awsEventsDebounce,
			OnThrottle: func(t inventory.Target, operation string) {
				metrics.APIThrottled(t.Scope, t.Provider, t.Account, t.Region, operation)
			},
			Log: ctrl.Log.WithName("events").WithValues("provider", "aws"),
		},
		gcp: gcpcloud.Options{
			OnThrottle: func(t inventory.Target, operation string) {
				metrics.APIThrottled(t.Scope, t.Provider, t.Account, t.Region, operation)
			},
			Log:                ctrl.Log.WithName("gcp"),
			EventsSubscription: gcpEventsSubscription,
			EventsDebounce:     gcpEventsDebounce,
			EventsLog:          ctrl.Log.WithName("events").WithValues("provider", "gcp"),
		},
		azure: azurecloud.Options{
			OnThrottle: func(t inventory.Target, operation string) {
				metrics.APIThrottled(t.Scope, t.Provider, t.Account, t.Region, operation)
			},
			Cloud:          azureCloudConfig,
			AuthorityHost:  azureAuthorityHost,
			Log:            ctrl.Log.WithName("azure"),
			EventsQueueURL: azureEventsQueueURL,
			EventsDebounce: azureEventsDebounce,
			EventsLog:      ctrl.Log.WithName("events").WithValues("provider", "azure"),
		},
	})
	if err != nil {
		setupLog.Error(err, "Failed to set up the providers", "providers", providerNames)
		os.Exit(1)
	}
	// Shared between the event sources, which fill it, and the scope controller, whose
	// auto-import policy asks it who created a resource nobody has tagged.
	creators := &controller.CreatorCache{}
	scopeReconciler := &controller.NetworkScopeReconciler{
		Client:      mgr.GetClient(),
		Scheme:      mgr.GetScheme(),
		Providers:   providers,
		APIReader:   mgr.GetAPIReader(),
		Concurrency: discoveryConcurrency,
		Creators:    creators,
		Recorder:    mgr.GetEventRecorder("network.hypersurgery.dev/networkscope"),
		Audit:       auditor,
		Identity:    identity,
	}
	if err := scopeReconciler.SetupWithManager(mgr); err != nil {
		setupLog.Error(err, "Failed to create controller", "controller", "networkscope")
		os.Exit(1)
	}
	for _, p := range providers.All() {
		name := p.Name()
		source := p.Events(provider.EventSink{
			Changed:       scopeReconciler.NotifyChanged,
			Created:       creators.Record,
			Received:      func(result string) { metrics.ChangeEvent(name, result) },
			ReceiveFailed: func() { metrics.ChangeEventError(name) },
		})
		if source == nil {
			continue
		}
		if err := mgr.Add(source); err != nil {
			setupLog.Error(err, "Failed to add the change event source", "provider", name)
			os.Exit(1)
		}
		metrics.ChangeEventSource(name, provider.EventResults)
		setupLog.Info("Consuming change events", "provider", name)
	}
	if err := (&controller.SheetExportReconciler{
		Client:    mgr.GetClient(),
		Scheme:    mgr.GetScheme(),
		APIReader: mgr.GetAPIReader(),
	}).SetupWithManager(mgr); err != nil {
		setupLog.Error(err, "Failed to create controller", "controller", "sheetexport")
		os.Exit(1)
	}
	if err := (&controller.SubnetClaimReconciler{
		Client:          mgr.GetClient(),
		Scheme:          mgr.GetScheme(),
		APIReader:       mgr.GetAPIReader(),
		Providers:       providers,
		WritesEnabled:   enableWrites,
		Notify:          scopeReconciler.NotifyChanged,
		Recorder:        mgr.GetEventRecorder("network.hypersurgery.dev/subnetclaim"),
		Audit:           auditor,
		WebhooksEnabled: enableWebhooks,
		ForbiddenCIDRs:  forbidden,
	}).SetupWithManager(mgr); err != nil {
		setupLog.Error(err, "Failed to create controller", "controller", "subnetclaim")
		os.Exit(1)
	}
	if enableWrites {
		setupLog.Info("Writes are enabled: SubnetClaims can create subnets and ResourceImports can write ownership")
	}
	if err := (&controller.ResourceImportReconciler{
		Client:          mgr.GetClient(),
		Scheme:          mgr.GetScheme(),
		APIReader:       mgr.GetAPIReader(),
		Providers:       providers,
		WritesEnabled:   enableWrites,
		Notify:          scopeReconciler.NotifyChanged,
		Recorder:        mgr.GetEventRecorder("network.hypersurgery.dev/resourceimport"),
		Audit:           auditor,
		WebhooksEnabled: enableWebhooks,
	}).SetupWithManager(mgr); err != nil {
		setupLog.Error(err, "Failed to create controller", "controller", "resourceimport")
		os.Exit(1)
	}
	if enableWebhooks {
		// First, so that the builders below find /convert taken.
		webhookv1.SetupConversionWebhookWithManager(mgr)
		if err := webhookv1.SetupNetworkScopeWebhookWithManager(mgr, providers); err != nil {
			setupLog.Error(err, "Failed to create webhook", "webhook", "NetworkScope")
			os.Exit(1)
		}
		if err := webhookv1.SetupSubnetClaimWebhookWithManager(mgr, providers, enableWrites, forbidden); err != nil {
			setupLog.Error(err, "Failed to create webhook", "webhook", "SubnetClaim")
			os.Exit(1)
		}
		if err := webhookv1.SetupResourceImportWebhookWithManager(mgr, providers, enableWrites); err != nil {
			setupLog.Error(err, "Failed to create webhook", "webhook", "ResourceImport")
			os.Exit(1)
		}
		// Conversion between v1beta1 and v1, served at /convert for every kind.
		for kind, setup := range map[string]func(ctrl.Manager) error{
			"Network":     webhookv1.SetupNetworkWebhookWithManager,
			"Subnet":      webhookv1.SetupSubnetWebhookWithManager,
			"SheetExport": webhookv1.SetupSheetExportWebhookWithManager,
		} {
			if err := setup(mgr); err != nil {
				setupLog.Error(err, "Failed to create webhook", "webhook", kind)
				os.Exit(1)
			}
		}
	}
	// +kubebuilder:scaffold:builder

	if err := mgr.AddHealthzCheck("healthz", healthz.Ping); err != nil {
		setupLog.Error(err, "Failed to set up health check")
		os.Exit(1)
	}
	if err := mgr.AddReadyzCheck("readyz", healthz.Ping); err != nil {
		setupLog.Error(err, "Failed to set up ready check")
		os.Exit(1)
	}

	setupLog.Info("Starting manager")
	if err := mgr.Start(ctrl.SetupSignalHandler()); err != nil {
		setupLog.Error(err, "Failed to run manager")
		os.Exit(1)
	}
}

// runBlocked runs the operator while unmigrated aws.hypersurgery/v1alpha1 objects exist: the
// metrics (hs_migration_pending_objects) and the probes, no controllers, no webhooks, and no
// leader election, so that a 0.8 replica still running during a rolling upgrade keeps the lease
// and can finish the migration. The readiness probe fails with the reason, so the rollout
// stops here and the 0.8 replicas stay. Once nothing is left, it exits, and the container is
// restarted into normal operation. It returns the exit code.
func runBlocked(cfg *rest.Config, options ctrl.Options, guard *migration.Guard) int {
	setupLog.Info("Not starting the controllers and webhooks: aws.hypersurgery/v1alpha1 objects are waiting for a "+
		"migration this release does not do; checking again every 30s", "guide", migration.UpgradeGuide)
	options.LeaderElection = false
	mgr, err := ctrl.NewManager(cfg, options)
	if err != nil {
		setupLog.Error(err, "Failed to start manager")
		return 1
	}
	guard.Recorder = mgr.GetEventRecorder("network.hypersurgery.dev/migration")
	if err := mgr.Add(guard); err != nil {
		setupLog.Error(err, "Failed to add the check for unmigrated objects")
		return 1
	}
	if err := mgr.AddHealthzCheck("healthz", healthz.Ping); err != nil {
		setupLog.Error(err, "Failed to set up health check")
		return 1
	}
	if err := mgr.AddReadyzCheck("migration", guard.Ready); err != nil {
		setupLog.Error(err, "Failed to set up ready check")
		return 1
	}
	err = mgr.Start(ctrl.SetupSignalHandler())
	switch {
	case errors.Is(err, migration.ErrCleared):
		// Exiting is the simplest way to start everything the normal way: the kubelet restarts
		// the container, and the next start finds nothing in the way.
		return 0
	case err != nil:
		setupLog.Error(err, "Failed to run manager")
		return 1
	}
	return 0
}

// uncachedClient reads from the API server directly: the guard runs before the manager and
// its caches exist, and must not watch a group this release no longer serves.
func uncachedClient(cfg *rest.Config) client.Reader {
	c, err := client.New(cfg, client.Options{Scheme: scheme})
	if err != nil {
		setupLog.Error(err, "Failed to create a client")
		os.Exit(1)
	}
	return c
}

// whoAmI asks the API server who the operator is, with a SelfSubjectReview, which every
// authenticated user may create. The answer is exactly what the admission webhook sees as the
// user of the operator's own requests, so the created-by annotation the operator writes and
// the one the webhook writes agree. An API server that cannot answer (older than 1.28) leaves
// it empty: the webhook still records the real user.
func whoAmI(cfg *rest.Config) string {
	c, err := client.New(cfg, client.Options{Scheme: scheme})
	if err != nil {
		setupLog.Error(err, "Failed to create a client to find out the operator's identity")
		return ""
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	review := &authenticationv1.SelfSubjectReview{}
	if err := c.Create(ctx, review); err != nil {
		setupLog.Error(err, "Failed to find out the operator's identity; imports the auto-import policy "+
			"creates are attributed by the admission webhook alone")
		return ""
	}
	setupLog.Info("Running as", "user", review.Status.UserInfo.Username)
	return review.Status.UserInfo.Username
}

// crdUpgrader builds the runnable that migrates the CRDs' storage version and configures their
// conversion. It reads past the cache: the operator does not watch CRDs, and has no right to.
//
// With the webhook it also builds the reader of the webhook certificate's CA, which the manager
// runs on every replica. caSecret, namespace/name, is the Secret that certificate is mounted
// from; empty leaves the mounted file as the only place the CA is read from.
func crdUpgrader(cfg *rest.Config, mgr ctrl.Manager, conversion, service, caSecret string, webhooks bool,
	certDir string) (*crdversions.Upgrader, error) {
	c, err := client.NewWithWatch(cfg, client.Options{Scheme: scheme})
	if err != nil {
		return nil, err
	}
	u := &crdversions.Upgrader{
		Client:     c,
		Recorder:   mgr.GetEventRecorder("network.hypersurgery.dev/crd-versions"),
		Conversion: conversion,
	}
	switch conversion {
	case crdversions.ConversionUnmanaged, crdversions.ConversionNone:
	case crdversions.ConversionWebhook:
		namespace, name, ok := strings.Cut(service, "/")
		if !ok || namespace == "" || name == "" {
			return nil, fmt.Errorf("--crd-conversion=webhook needs --conversion-webhook-service=<namespace>/<name>, got %q",
				service)
		}
		if !webhooks {
			setupLog.Info("The webhooks are not served, so the CRDs' conversion is left to the API server",
				"crd-conversion", crdversions.ConversionNone)
			u.Conversion = crdversions.ConversionNone
			break
		}
		if certDir == "" {
			certDir = webhookv1.DefaultCertDir
		}
		u.Service = types.NamespacedName{Namespace: namespace, Name: name}
		u.Authorities = &crdversions.Authorities{File: filepath.Join(certDir, "ca.crt")}
		if caSecret != "" {
			namespace, name, ok := strings.Cut(caSecret, "/")
			if !ok || namespace == "" || name == "" {
				return nil, fmt.Errorf("--conversion-ca-secret must be <namespace>/<name>, got %q", caSecret)
			}
			u.Authorities.Secret = types.NamespacedName{Namespace: namespace, Name: name}
			u.Authorities.Watcher = c
		}
	default:
		return nil, fmt.Errorf("--crd-conversion must be %q, %q or empty, got %q",
			crdversions.ConversionWebhook, crdversions.ConversionNone, conversion)
	}
	return u, nil
}

// migrateManifests is `manager migrate-manifests`: aws.hypersurgery/v1alpha1 or
// network.hypersurgery.dev/v1beta1 manifests on stdin, network.hypersurgery.dev/v1 manifests on
// stdout, notes on stderr.
func migrateManifests(args []string) int {
	fs := flag.NewFlagSet("migrate-manifests", flag.ContinueOnError)
	fs.Usage = func() {
		_, _ = fmt.Fprint(fs.Output(), `Usage: manager migrate-manifests < old.yaml > new.yaml

Rewrites manifests as network.hypersurgery.dev/v1:

- aws.hypersurgery/v1alpha1 NetworkScope, SubnetClaim, ResourceImport and SheetExport documents
  are converted with the mapping the in-cluster migration of 0.8 used. VPC and Subnet documents
  are left out: the operator discovers them. Comments inside these documents are not kept, and
  neither is status: objects in a cluster, with their reservations and history, were migrated
  by 0.8 only.
- network.hypersurgery.dev/v1beta1 documents get apiVersion network.hypersurgery.dev/v1 and are
  otherwise kept as written, comments included: v1 has the same fields.

Every other document is copied unchanged. Notes about what changed (for example an unset
namespaceSelector made explicit) go to stderr.
`)
	}
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if fs.NArg() > 0 {
		fs.Usage()
		return 2
	}
	if err := migration.Manifests(os.Stdin, os.Stdout, os.Stderr); err != nil {
		_, _ = fmt.Fprintln(os.Stderr, "migrate-manifests:", err)
		return 1
	}
	return 0
}
