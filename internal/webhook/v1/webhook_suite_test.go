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

package v1

import (
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	. "github.com/onsi/ginkgo/v2"
	. "github.com/onsi/gomega"

	"k8s.io/client-go/kubernetes/scheme"
	"k8s.io/client-go/rest"
	ctrl "sigs.k8s.io/controller-runtime"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/envtest"
	logf "sigs.k8s.io/controller-runtime/pkg/log"
	"sigs.k8s.io/controller-runtime/pkg/log/zap"
	metricsserver "sigs.k8s.io/controller-runtime/pkg/metrics/server"
	"sigs.k8s.io/controller-runtime/pkg/webhook"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	networkv1beta1 "hypersurgery.dev/subnet-operator/api/v1beta1"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	azurecloud "hypersurgery.dev/subnet-operator/internal/cloud/azure"
	gcpcloud "hypersurgery.dev/subnet-operator/internal/cloud/gcp"
	"hypersurgery.dev/subnet-operator/internal/provider"
	// +kubebuilder:scaffold:imports
)

// These tests use Ginkgo (BDD-style Go testing framework). Refer to
// http://onsi.github.io/ginkgo/ to learn more about Ginkgo.

var (
	ctx       context.Context
	cancel    context.CancelFunc
	k8sClient client.Client
	cfg       *rest.Config
	testEnv   *envtest.Environment
	// testProviders is the operator's provider set: AWS, GCP and Azure, whose rules the
	// webhooks apply. The webhooks never call the cloud, so none has clients.
	testProviders = provider.MustRegistry(awscloud.NewProvider(awscloud.Clients{}, nil),
		gcpcloud.NewProvider(gcpcloud.Options{}), azurecloud.NewProvider(azurecloud.Options{}))
)

func TestAPIs(t *testing.T) {
	RegisterFailHandler(Fail)

	RunSpecs(t, "Webhook Suite")
}

var _ = BeforeSuite(func() {
	logf.SetLogger(zap.New(zap.WriteTo(GinkgoWriter), zap.UseDevMode(true)))

	ctx, cancel = context.WithCancel(context.TODO())

	var err error
	err = networkv1.AddToScheme(scheme.Scheme)
	Expect(err).NotTo(HaveOccurred())
	// With both versions in the scheme, envtest points the CRDs' conversion at the webhook
	// server below, which serves /convert: v1beta1 requests go through the real conversion.
	err = networkv1beta1.AddToScheme(scheme.Scheme)
	Expect(err).NotTo(HaveOccurred())

	// +kubebuilder:scaffold:scheme

	By("bootstrapping test environment")
	testEnv = &envtest.Environment{
		CRDDirectoryPaths:     []string{filepath.Join("..", "..", "..", "config", "crd", "bases")},
		ErrorIfCRDPathMissing: true,

		WebhookInstallOptions: envtest.WebhookInstallOptions{
			Paths: []string{filepath.Join("..", "..", "..", "config", "webhook")},
		},
	}

	// Retrieve the first found binary directory to allow running tests from IDEs
	if getFirstFoundEnvTestBinaryDir() != "" {
		testEnv.BinaryAssetsDirectory = getFirstFoundEnvTestBinaryDir()
	}

	// cfg is defined in this file globally.
	cfg, err = testEnv.Start()
	Expect(err).NotTo(HaveOccurred())
	Expect(cfg).NotTo(BeNil())

	k8sClient, err = client.New(cfg, client.Options{Scheme: scheme.Scheme})
	Expect(err).NotTo(HaveOccurred())
	Expect(k8sClient).NotTo(BeNil())

	// start webhook server using Manager.
	webhookInstallOptions := &testEnv.WebhookInstallOptions
	mgr, err := ctrl.NewManager(cfg, ctrl.Options{
		Scheme: scheme.Scheme,
		WebhookServer: webhook.NewServer(webhook.Options{
			Host:    webhookInstallOptions.LocalServingHost,
			Port:    webhookInstallOptions.LocalServingPort,
			CertDir: webhookInstallOptions.LocalServingCertDir,
		}),
		LeaderElection: false,
		Metrics:        metricsserver.Options{BindAddress: "0"},
	})
	Expect(err).NotTo(HaveOccurred())

	SetupConversionWebhookWithManager(mgr)

	// Writes are enabled here so the specs see the rules and not the "operator runs
	// read-only" warning; the warning has a spec of its own that calls the validator directly.
	err = SetupSubnetClaimWebhookWithManager(mgr, testProviders, true, nil)
	Expect(err).NotTo(HaveOccurred())

	err = SetupNetworkScopeWebhookWithManager(mgr, testProviders)
	Expect(err).NotTo(HaveOccurred())

	err = SetupResourceImportWebhookWithManager(mgr, testProviders, true)
	Expect(err).NotTo(HaveOccurred())

	for _, setup := range []func(ctrl.Manager) error{
		SetupNetworkWebhookWithManager, SetupSubnetWebhookWithManager, SetupSheetExportWebhookWithManager,
	} {
		Expect(setup(mgr)).To(Succeed())
	}

	// +kubebuilder:scaffold:webhook

	go func() {
		defer GinkgoRecover()
		err = mgr.Start(ctx)
		Expect(err).NotTo(HaveOccurred())
	}()

	// wait for the webhook server to get ready.
	dialer := &net.Dialer{Timeout: time.Second}
	addrPort := fmt.Sprintf("%s:%d", webhookInstallOptions.LocalServingHost, webhookInstallOptions.LocalServingPort)
	Eventually(func() error {
		// The certificate is the self-signed one envtest just generated, so it cannot be
		// verified; the floor on the protocol version still applies, and a scanner is right
		// to insist on it even in a test.
		conn, err := tls.DialWithDialer(dialer, "tcp", addrPort, &tls.Config{
			InsecureSkipVerify: true, // #nosec G402 -- envtest's own throwaway certificate
			MinVersion:         tls.VersionTLS12,
		})
		if err != nil {
			return err
		}

		return conn.Close()
	}).Should(Succeed())
})

var _ = AfterSuite(func() {
	By("tearing down the test environment")
	cancel()
	err := testEnv.Stop()
	Expect(err).NotTo(HaveOccurred())
})

// getFirstFoundEnvTestBinaryDir locates the first binary in the specified path.
// ENVTEST-based tests depend on specific binaries, usually located in paths set by
// controller-runtime. When running tests directly (e.g., via an IDE) without using
// Makefile targets, the 'BinaryAssetsDirectory' must be explicitly configured.
//
// This function streamlines the process by finding the required binaries, similar to
// setting the 'KUBEBUILDER_ASSETS' environment variable. To ensure the binaries are
// properly set up, run 'make setup-envtest' beforehand.
func getFirstFoundEnvTestBinaryDir() string {
	basePath := filepath.Join("..", "..", "..", "bin", "k8s")
	entries, err := os.ReadDir(basePath)
	if err != nil {
		logf.Log.Error(err, "Failed to read directory", "path", basePath)
		return ""
	}
	for _, entry := range entries {
		if entry.IsDir() {
			return filepath.Join(basePath, entry.Name())
		}
	}
	return ""
}

// mustCreate creates an object through the API server, so the whole admission chain runs:
// the defaulting webhook first, then the validating one. It retries while the webhook's
// cache is still catching up with the fixtures the spec created a moment ago.
func mustCreate(obj client.Object) {
	GinkgoHelper()
	Eventually(func() error {
		return k8sClient.Create(ctx, obj)
	}, 10*time.Second, 200*time.Millisecond).Should(Succeed())
}

// expectDenied creates an object and expects the validating webhook to refuse it with a
// message that says which field is wrong and why.
func expectDenied(obj client.Object, message string) {
	GinkgoHelper()
	Eventually(func(g Gomega) {
		err := k8sClient.Create(ctx, obj)
		g.Expect(err).To(HaveOccurred(), "the object was accepted")
		g.Expect(err.Error()).To(ContainSubstring(message))
	}, 10*time.Second, 200*time.Millisecond).Should(Succeed())
}

// expectUpdateDenied changes an object and expects the validating webhook to refuse it.
func expectUpdateDenied(obj client.Object, message string) {
	GinkgoHelper()
	err := k8sClient.Update(ctx, obj)
	Expect(err).To(HaveOccurred(), "the update was accepted")
	Expect(err.Error()).To(ContainSubstring(message))
}

// awsOf returns the account's AWS settings, adding them when it has none.
func awsOf(a *networkv1.Account) *networkv1.AWSAccount {
	if a.AWS == nil {
		a.AWS = &networkv1.AWSAccount{}
	}
	return a.AWS
}

// operatorUser is who the webhooks believe the operator is. The specs act as the operator
// through an impersonating client, to check what only the operator may do.
const operatorUser = "system:serviceaccount:subnet-operator-system:subnet-operator"
