# subnet-operator

[![CI](https://github.com/aivandrago/subnet-operator/actions/workflows/ci.yml/badge.svg)](https://github.com/aivandrago/subnet-operator/actions/workflows/ci.yml)
[![Security](https://github.com/aivandrago/subnet-operator/actions/workflows/security.yml/badge.svg)](https://github.com/aivandrago/subnet-operator/actions/workflows/security.yml)
[![CodeQL](https://github.com/aivandrago/subnet-operator/actions/workflows/codeql.yml/badge.svg)](https://github.com/aivandrago/subnet-operator/actions/workflows/codeql.yml)
[![gitleaks](https://github.com/aivandrago/subnet-operator/actions/workflows/gitleaks.yml/badge.svg)](https://github.com/aivandrago/subnet-operator/actions/workflows/gitleaks.yml)
[![Coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fhypersurgery.dev%2Fbadges%2Fcoverage.json)](https://github.com/aivandrago/subnet-operator/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/aivandrago/subnet-operator/badge)](https://scorecard.dev/viewer/?uri=github.com/aivandrago/subnet-operator)
[![Go](https://img.shields.io/github/go-mod/go-version/aivandrago/subnet-operator)](go.mod)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

A Kubernetes operator, running in EKS, that manages cloud networks and subnets based on
resource tags: AWS VPCs and subnets, Google Cloud VPC networks and subnetworks from 2.0, and
Azure virtual networks and subnets from 3.0, behind one provider interface.
It replaces hand-maintained VPC/subnet inventories (the usual shared spreadsheet)
with an automatically discovered, always-current inventory and on-demand CIDR allocation.

Project page: https://hypersurgery.dev · install guide: https://hypersurgery.dev/docs/ ·
charts: https://charts.hypersurgery.dev · demo dashboard (installable):
https://hypersurgery.dev/dashboard/
(sources in [`site/`](site)).

## Status

**Stable.** The latest release is v3.3.0; Azure came with 3.0.

What "stable" promises:

- **The API.** `network.hypersurgery.dev/v1` changes only in ways that keep existing manifests
  and clients working, for the whole 1.x line and for as long as v1 is served: 2.0 and 3.0 stay
  on v1 and add their providers to it. The rules, and the test that holds the schema to them, are in
  [docs/api-compatibility.md](docs/api-compatibility.md). The field reference is
  [docs/reference/api.md](docs/reference/api.md), generated from the Go types.
- **Upgrades.** Within 1.x nothing breaks: a breaking change waits for a major release, and
  what is deprecated stays for at least two minor releases or six months. Each major adds a
  provider (GCP in 2.0, Azure in 3.0) and may carry the breaking changes that provider needs,
  each with an upgrade guide section ([policy](docs/policy.md#major-releases-and-new-providers)).
  Every change is tested as an upgrade from the latest release. Kubernetes 1.34 to 1.37 are
  supported, the oldest and newest tested in CI. Versioning, deprecation and how security fixes ship:
  [docs/policy.md](docs/policy.md).

What it does: read-only discovery is the default and the part that has had the most use. The
operator finds VPCs and subnets across accounts and regions, mirrors them as `Network` and
`Subnet` objects, reports compliance findings, exports them to a Google Sheet and publishes
Prometheus metrics, calling only EC2 `Describe*` APIs. Everything that writes is opt-in and gated
behind `--enable-writes` and a separate write role: `SubnetClaim` allocates CIDRs and can create
subnets, `ResourceImport` and the auto-import policy bring untagged resources under management by
tagging them. The operator never deletes a cloud resource.

Invalid objects are refused at `kubectl apply` by admission webhooks; every import, allocation
and policy decision leaves a Kubernetes Event and a line in a JSON [audit stream](docs/audit.md);
the chart runs two replicas; and the image is public and multi-arch, and it and the chart are
signed with cosign.

What is **not** proven yet: the operator has not been run against a real AWS organization,
the GCP provider of 2.0 not against a real Google Cloud project (#50), and the Azure provider of
3.0 not against a real Azure subscription (#56). CI runs the
operator against [Moto](https://github.com/getmoto/moto) (an AWS API emulator) in Kind, against a
fake EC2 at the documented scale, against in-repository fakes of the Google APIs and of Azure
Resource Manager, Microsoft Entra ID and Queue Storage, and as an
upgrade from the previous release, but no conformance run against real accounts, projects or
subscriptions has happened. For Azure that leaves open what only a subscription can confirm:
that the roles in `deploy/azure` are enough, the error codes the operator recognises, and the
fields of the events; the [Azure guide](docs/azure.md) marks each place. If you run it in your
organization, even read-only for a
day, a report of what worked and what did not is the most useful contribution there is
([CONTRIBUTING.md](CONTRIBUTING.md)).

AWS, GCP from 2.0 and Azure from 3.0 are released, all on the same `v1` API
([ADR 0002](docs/adr/0002-multi-cloud-model.md)). The GCP provider (`providers.gcp.enabled`,
`--providers=aws,gcp`) discovers VPC networks and subnetworks with their IP usage and
Resource Manager tags, with the operator's own Google identity (GKE Workload Identity or
Workload Identity Federation) or a service account per project it impersonates. With
`--enable-writes` it creates subnetworks and binds ownership tags, through the account's write
service account where one is named, and it receives change events from Cloud Audit Logs through
a log sink and Pub/Sub when that is set up. 2.0 has one
breaking change: the ownership tag keys the operator writes are provider-dependent (`hs/*` stays
on AWS, `hs-*` on GCP and Azure; [upgrade guide](docs/operations/upgrades.md#upgrading-from-1x-to-20)).

The Azure provider (`providers.azure.enabled`, `--providers=azure`) discovers the
virtual networks and subnets of a scope's subscriptions with their address usage, through Azure
Resource Manager, as the operator's own Azure identity or an identity per subscription
(`accounts[].azure.clientID`, `writeClientID`, `tenantID` for other tenants), all through
Microsoft Entra Workload ID ([roles and setup](deploy/azure/README.md)). Azure
subnets cannot carry tags, so a subnet's ownership is read from its virtual network: the tag
`hs-subnet-<subnet name>`, or else the network's own `hs-owner`, `hs-env` and `hs-tier`. Tag
names are matched without regard to case, as Azure does (values exactly), and
`spec.azure.resourceGroups` limits discovery to some resource groups. With `--enable-writes`
it creates subnets for claims and writes ownership for imports and the auto-import policy,
through the Tags API's `Merge` and only ever adding: a value that is already set is never
replaced, and the 50 tags a virtual network may carry, which its subnets' entries share, are
checked before anything is written (`TagBudgetExceeded`, the `NetworkTagBudgetLow` alert). An
import reads its virtual network first: a subnet that does not exist is refused
(`ResourceNotFound`) instead of leaving an entry behind, and the import's region is the
network's location.
Change events come from Event Grid through a Storage queue when that is set up
([`deploy/azure/events.md`](deploy/azure/events.md)); they do not say who created a resource,
so the auto-import policy's `fromCreator` rules never match on Azure. The provider has been
tested against in-repository fakes of the Azure APIs, not yet against real subscriptions
(#56). The [Azure guide](docs/azure.md) has the setup from scratch, and what
3.0 changes for an upgrade is collected in
[2.x to 3.0](docs/operations/upgrades.md#upgrading-from-2x-to-30). 3.0 has no breaking change:
it is a major release because it adds a provider.

### Upgrading

- **From 2.x:** the usual two steps, the new CRDs and then the chart. Nothing is migrated,
  nothing changes for AWS or GCP scopes, and no value, flag, metric or alert of 2.x is removed
  or renamed; the Azure provider is off until you enable it. See
  [2.x to 3.0](docs/operations/upgrades.md#upgrading-from-2x-to-30).
- **From 1.x:** upgrade to 2.0 first, then to 3.0. Nothing is migrated and nothing changes on
  AWS: the tag keys the operator
  writes there stay `hs/*`. Check what takes the operator's tag keys to be the same for every
  provider, since GCP and Azure use `hs-*`. See
  [1.x to 2.0](docs/operations/upgrades.md#upgrading-from-1x-to-20).
- **From 0.9:** upgrade to 1.0 first, then to 2.0 and 3.0. On the way to 1.0 the operator moves what
  0.9 stored at `v1beta1` to `v1` on its own; `v1beta1` stays served, deprecated. The chart values and flags 0.9 deprecated (`events.*`, `aws.*`,
  `networkPolicy.egress.podIdentity`, `--events-*`) are refused from 1.0: move them under
  `providers.aws` first. See [0.9 to 1.0](docs/operations/upgrades.md#upgrading-from-09-to-10).
- **From anything older:** [the upgrade guide](docs/operations/upgrades.md) has the path from
  each 0.x release. Releases up to 0.7 used the API group `aws.hypersurgery` and the chart
  `aws-subnet-operator`, and upgrade through 0.8, which migrates their objects.

## Getting started

The path from nothing to an inventory: IAM roles in AWS, optionally change events, the chart,
then a `NetworkScope` that says which accounts and regions to read.

**Google Cloud** (from 2.0) has a guide of its own:
[docs/gcp.md](docs/gcp.md) — enabling the provider, GKE Workload Identity or Workload Identity
Federation, read and write service accounts, the roles in `deploy/gcp`, tag keys and values, and
a first scope and claim. **Azure** (from 3.0) has one too:
[docs/azure.md](docs/azure.md) — Microsoft Entra Workload ID on AKS and elsewhere, read and write
identities per subscription, the roles in `deploy/azure`, subnet ownership on the virtual
network and its tag budget, change events, and a first scope, claim and import. Every permission
of the three clouds, and why it is needed, is in the [IAM reference](docs/reference/iam.md).

### 0. What you need

- An EKS cluster (Kubernetes 1.34 to 1.37) for the operator, in a hub account that may assume
  roles in the other accounts.
- Helm 3.8 or later (or OLM, see below).
- For production, [cert-manager](https://cert-manager.io/) for the webhook certificate: the chart
  uses it when it is installed and signs a certificate of its own otherwise, which is fine for a
  trial ([why](charts/subnet-operator/README.md#admission-webhooks)).

### 1. IAM

- **Hub account** (where EKS runs): create a role for the operator's service account
  (with the chart, `<namespace>/<release name>`, e.g. `subnet-operator-system/subnet-operator`) with
  [EKS Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html) or IRSA,
  and attach [`deploy/iam/operator-policy.json`](deploy/iam/operator-policy.json).
- **Spoke accounts**: deploy [`deploy/iam/spoke-readonly-role.cfn.yaml`](deploy/iam/spoke-readonly-role.cfn.yaml)
  to every account with a service-managed StackSet, passing the hub role ARN as `OperatorRoleArn`.
- **Writes** (later, only if you want `SubnetClaim`s to create subnets or imports to tag):
  [`deploy/iam/spoke-write-role.cfn.yaml`](deploy/iam/spoke-write-role.cfn.yaml), only to the
  accounts that allow it.

For IRSA, set the chart's `providers.aws.irsaRoleARN` (it becomes the `eks.amazonaws.com/role-arn`
annotation of the service account); Pod Identity needs nothing.

### 2. Change events (optional, recommended)

Without events, changes show up at the next resync (`resyncInterval`, 10 minutes by default).
With events, a changed account/region is resynced about 10 seconds after the API call.

```
spoke account, every region                      hub account
CloudTrail ─► EventBridge rule ──PutEvents──►  default bus ─► rule ─► SQS ─► operator
```

1. Make sure CloudTrail records management (write) events everywhere, e.g. with an organization trail.
2. Hub account: deploy [`deploy/events/hub-events.cfn.yaml`](deploy/events/hub-events.cfn.yaml)
   in the operator's region. Pass `OrganizationId`.
3. Spoke accounts: deploy [`deploy/events/spoke-events.cfn.yaml`](deploy/events/spoke-events.cfn.yaml)
   with a StackSet to every account and region in the scope, passing the hub `EventBusArn` output.
4. Set the chart's `providers.aws.events.queueUrl` to the `QueueUrl` output (the operator's flag
   is `--aws-events-queue-url`). The hub policy already allows the queue
   (`deploy/iam/operator-policy.json`).

The operator only resyncs the account/region an event names. It ignores failed calls and tags on
non-network resources, and it collects events for `--aws-events-debounce` (10s) so a burst of calls
causes one resync. Free-IP counts change with every ENI and are not event-driven: they are
refreshed by the periodic full resync, which also covers lost events.

**GCP** (from 2.0): an aggregated log sink routes the Admin Activity audit logs of
networks, subnetworks and their tag bindings to a Pub/Sub topic, and the operator pulls a
subscription of it with its own Google identity, which needs `roles/pubsub.subscriber` on the
subscription. [`deploy/gcp/events.md`](deploy/gcp/events.md) has the setup with gcloud and with
Terraform; the chart value is `providers.gcp.events.subscription` (the flag
`--gcp-events-subscription`). A subnetwork change resyncs its project and region, a network
change every region of its project, since networks are global in GCP.

**Azure** (from 3.0): each subscription's Event Grid system topic delivers the write
and delete events of virtual networks to a Storage queue, which the operator polls with its own
Azure identity; that needs the Storage Queue Data Message Processor role on the queue and no
key. [`deploy/azure/events.md`](deploy/azure/events.md) has the Bicep templates; the chart value
is `providers.azure.events.queueUrl` (the flag `--azure-events-queue-url`). An event names no
location: a network the last discovery listed resyncs its own subscription and location, any
other every location of its subscription.

### 3. Install

With Helm, from the chart repository (values documented in the chart's
[README](charts/subnet-operator/README.md)):

```sh
helm repo add hypersurgery https://charts.hypersurgery.dev
helm install subnet-operator hypersurgery/subnet-operator \
  -n subnet-operator-system --create-namespace \
  -f examples/values-minimal.yaml
```

The same chart is published to ghcr.io as an OCI artifact, signed with cosign keyless by the
release workflow like the image, and attached to the GitHub release:

```sh
cosign verify ghcr.io/aivandrago/charts/subnet-operator:<version> \
  --certificate-identity-regexp '^https://github.com/aivandrago/subnet-operator/\.github/workflows/release\.yml@' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
helm install subnet-operator oci://ghcr.io/aivandrago/charts/subnet-operator \
  --version <version> \
  -n subnet-operator-system --create-namespace \
  -f examples/values-minimal.yaml
```

The identity pins the release workflow, not just the repository: another workflow of the
repository that holds an OIDC token (the Scorecard job does) cannot produce a signature that
passes this check.

**OLM**, for OpenShift and other clusters that install operators through the Operator Lifecycle
Manager: from 1.0 every release publishes a signed bundle image,
`ghcr.io/aivandrago/subnet-operator-bundle:<tag>`, and attaches the bundle to its GitHub release.
The OperatorHub.io listing follows once it has been accepted there; until then, install from the
bundle image. The bundle has fewer options than the chart (one replica, no alerts or dashboard):
[docs/olm.md](docs/olm.md).

**kustomize**, without the webhooks unless you uncomment its `[WEBHOOK]` and `[CERTMANAGER]`
sections, which need cert-manager for the certificate:

```sh
make docker-build docker-push IMG=<registry>/subnet-operator:<tag>
make deploy IMG=<registry>/subnet-operator:<tag>
```

### 4. The first scope

A `NetworkScope` names the provider, the accounts (with the role to assume in each), the regions
and which VPCs to read. Start from [`examples/01-single-account.yaml`](examples/01-single-account.yaml)
(the operator's own account) or [`examples/02-organization.yaml`](examples/02-organization.yaml)
(several accounts), edit the account IDs and regions, and apply it:

```sh
kubectl apply -f examples/02-organization.yaml
kubectl get nscope
```

```
NAME           PROVIDER   NETWORKS   SUBNETS   UNMANAGED   READY   LAST SYNC
organization   AWS        12         71        4           True    40s
```

`READY` is `True` (reason `Synced`) once every account/region was read. `False` says why in the
condition: `SyncFailed` (an account/region could not be read: usually a role or trust policy),
`Throttled` (EC2 rate-limited it; it is retried on its own) or `ProviderNotEnabled`. Per-target
errors are in `status.targets`; `kubectl describe nscope organization` shows both, and the
[runbook](docs/operations/runbook.md) has what to do about each. The chart can also create the
scope from values (`networkScope.create`, see
[`examples/values-organization.yaml`](examples/values-organization.yaml)).

### 5. Google Sheet export (optional)

For people who still want a table, the operator can mirror a scope's subnets into a Google Sheet.
The sheet is an output only: it is rewritten on every refresh and never read back, so the
spreadsheet stops being a thing anyone maintains by hand.

1. Create a Google Cloud service account, enable the Sheets API and download its JSON key.
2. Share the spreadsheet with the service account address (`...@...iam.gserviceaccount.com`) as an editor.
3. Store the key and create the export:

```sh
kubectl create secret generic google-sheets -n subnet-operator-system \
  --from-file=credentials.json=./service-account.json
kubectl apply -f config/samples/network_v1_sheetexport.yaml   # edit spreadsheetID first
kubectl get sheetexports.network.hypersurgery.dev
```

Columns: provider, account, region, network (VPC) and its name, subnet and its name, CIDR, zone,
public, tier, owner, environment, total and free IPs, utilization, missing tags, route table and
when that account/region was last synced, plus one column per key in `extraTagColumns`.
The tab is created if missing, its header is frozen, and the range is protected with a warning
so nobody mistakes it for a document they can edit.

### 6. Use

```sh
kubectl get hypersurgery                      # every kind of the project
kubectl get nscope                            # NetworkScopes
kubectl get hsnet -o wide                     # Networks (AWS VPCs)
kubectl get hssubnet -o wide                  # Subnets
kubectl get hssubnet -l network.hypersurgery.dev/account=222222222222,network.hypersurgery.dev/region=eu-central-1
```

```
NAME              NETWORK    CIDR           ZONE            FREE IPS   USED %   OWNER
subnet-0a1b2c3d   vpc-0aaa   10.20.1.0/24   eu-central-1a   51         79       team-payments
```

`networks` and `subnets` are plain names other projects use too (OpenShift, Kube-OVN), so the
kinds have prefixed short names and the `hypersurgery` category; where another project's
`subnets` is installed (or the `aws.hypersurgery` CRDs an upgrade from 0.7 left behind), use the
short names or the full resource name, e.g. `subnets.network.hypersurgery.dev`.

Users should have read-only RBAC on `networks` and `subnets` (a ready-made ClusterRole is in
[`examples/04-read-only-access.yaml`](examples/04-read-only-access.yaml)): the operator
overwrites manual edits on the next resync.

## Metrics

Served on the controller-runtime metrics endpoint (`config/prometheus` has a ServiceMonitor).
Every metric has a `provider` label (`aws`, `gcp`, `azure`; lowercase, like other label values). Labels
name a network `network_id` and an availability zone `zone`, whatever the cloud calls them.

| Metric | Labels | Meaning |
|---|---|---|
| `hs_subnet_available_ips` | provider, scope, account, region, network_id, subnet_id, name, cidr, zone, owner, env, tier, public | Free IPv4 addresses. Only for subnets with an IPv4 CIDR: an IPv6-only subnet has no IPv4 capacity to report |
| `hs_subnet_total_ips` | same | Usable IPv4 addresses (the CIDR size minus what the provider reserves, 5 on AWS); likewise only for subnets with an IPv4 CIDR |
| `hs_subnet_missing_required_tags` | same | Required tags absent or empty |
| `hs_subnet_claim_ready` | provider, namespace, name, reason | 1 when a `SubnetClaim` is fulfilled, 0 while it is not; `reason` is its Ready condition's, `provider` its scope's (empty while the scope does not exist) |
| `hs_resource_import_ready` | provider, namespace, name, state, reason | 1 when a `ResourceImport` has settled (applied, or a dry run), 0 while it is pending or failed |
| `hs_network_cidr_overlaps` | provider, scope, account, region, network_id, name, owner, env | Other networks in the scope whose CIDRs overlap this one; on GCP, whose subnetworks' ranges overlap this network's |
| `hs_network_peered_cidr_overlaps` | provider, scope, account, region, network_id, name, owner, env | Of those, the networks peered with this one. Only for GCP networks, whose peerings the operator reads |
| `hs_network_tags` | provider, scope, account, region, network_id, name, owner, env | Tags the network carries, its subnets' ownership entries included, of the 50 Azure allows on a resource. Only for Azure virtual networks (from 3.0) |
| `hs_network_orphaned_ownership_entries` | provider, scope, account, region, network_id, name, owner, env | Of those tags, the ownership entries (`hs-subnet-<name>`) whose subnet does not exist; `manager azure-orphaned-entries` lists them. Only for Azure virtual networks (from 3.2) |
| `hs_target_up` | provider, scope, account, region | 1 if the account/region is reachable: the last discovery succeeded or was only throttled |
| `hs_target_sync_errors_total` | provider, scope, account, region | Failed discoveries, not counting throttled ones |
| `hs_target_throttled` | provider, scope, account, region | 1 while the account/region is backed off because its cloud throttled its last discovery |
| `hs_api_throttled_total` | provider, scope, account, region, operation | Cloud API calls throttled, per attempt, including attempts a retry rode out |
| `hs_scope_last_sync_timestamp_seconds` | provider, scope | Last finished sync |
| `hs_unmanaged_resources` | provider, scope, account, region, kind | Resources without the managed tag, right now; `kind` is `network` or `subnet` |
| `hs_unmanaged_resources_total` | provider, scope, account, region, kind | Unmanaged resources seen for the first time; alert on an increase |
| `hs_auto_imports_total` | provider, scope, account, region, result | Auto-import decisions: applied, dryrun, skipped, no_owner. All four exist, at 0, for every target of a scope that runs the policy |
| `hs_change_events_total` | provider, result | Change events read from the provider's event source (SQS, Pub/Sub, an Azure Storage queue): `resync` (its target is resynced), `ignored` (nothing the inventory shows, or a failed call) or `malformed` (unreadable, dropped). All three exist, at 0, while an event source runs |
| `hs_change_event_errors_total` | provider | Failed attempts to read from the event source, which retries with backoff; at 0 while one runs |
| `hs_migration_pending_objects` | kind | `aws.hypersurgery/v1alpha1` objects 0.8 never migrated to `network.hypersurgery.dev`; while it is above zero at startup the operator runs no controllers and stays not ready ([upgrade guide](docs/operations/upgrades.md#objects-08-never-migrated)); 0 once the old CRDs are gone |
| `hs_crd_stored_versions` | kind, version | 1 for each version a CRD's `status.storedVersions` lists: `v1` alone once the operator has rewritten what 0.9 stored at v1beta1 ([upgrade guide](docs/operations/upgrades.md#what-the-operator-does-on-its-first-start)) |
| `hs_storage_migration_rewritten_objects_total` | kind | Objects the operator rewrote at the storage version after an upgrade |

The counters behind alerts start at 0 rather than appearing at their first count, so
`increase()` sees the first rise after a restart: `hs_target_sync_errors_total` and
`hs_unmanaged_resources_total` from a target's first sync, and `hs_auto_imports_total` for all
four results once its scope runs the auto-import policy.

Coming from 0.8, which named these metrics `hs_aws_<name>`: the mapping and a recipe for rules
and dashboards of your own are in
[the upgrade guide](docs/operations/upgrades.md#metrics-and-alerts).

### Dashboard and alerts

The same panels are browsable as a demo with synthetic data at
https://hypersurgery.dev/dashboard/, which also installs as an offline app. It shows AWS
accounts, GCP projects and Azure subscriptions, each
named the way its cloud names them (projects, global VPC networks, regional subnetworks with
their secondary ranges; subscriptions, virtual networks, locations, and how many virtual networks
are close to Azure's 50 tags), with a switch to show one cloud; `?provider=gcp` or
`?provider=azure` links straight to it. Its cost panels are a
prototype with synthetic AWS figures: the operator computes no costs.

The app shows your own cluster too, reading it with your own Kubernetes credentials — the API
server decides what you see, and an import is created in your name:

- **kubectl proxy**, nothing to install: `kubectl proxy --www=site --www-prefix=/ui/` from a
  checkout, then open `http://127.0.0.1:8001/ui/dashboard/?source=kubectl`.
- **In the cluster**: `dashboard.enabled=true` in the chart runs it as a second entrypoint of the
  operator's image. It has no permissions of its own and forwards each viewer's bearer token —
  from your SSO proxy, or pasted into the app — for reads of the `network.hypersurgery.dev` group
  and the creation of `ResourceImport`s, and nothing else. See the
  [chart README](charts/subnet-operator/README.md#the-dashboard-app).

The chart ships a Grafana dashboard
([`charts/subnet-operator/dashboards/subnet-inventory.json`](charts/subnet-operator/dashboards/subnet-inventory.json)):
headline counts, utilization by environment, free addresses by account, the fullest subnets,
subnets missing required tags, what is still unmanaged, what the auto-import policy decided,
account health and the age of the last full sync.
Set `grafanaDashboard.enabled=true` and the Grafana sidecar imports it; `prometheusRule.enabled=true`
adds alerts for an operator that is down, nearly full and full subnets, unreachable accounts,
accounts their cloud keeps throttling, CIDR overlaps (peered networks first), a stale inventory, change events that
cannot be read, new unmanaged resources, claims and imports that do not settle, and what the
auto-import policy tagged.
Every one of those alerts has a runbook entry — what it means, how to confirm it, what to do and
when to ignore it — in the [runbook](docs/operations/runbook.md), and the
[operations index](docs/operations/README.md) maps alerts and symptoms to their entries.

Example alerts:

```promql
# Subnet more than 80% used
1 - hs_subnet_available_ips / hs_subnet_total_ips > 0.8
# Account/region not reachable
hs_target_up == 0
# Account/region reachable, but throttled by its cloud and backed off
hs_target_throttled == 1
# Overlapping network CIDRs
hs_network_cidr_overlaps > 0
# ... between networks that are peered (GCP)
hs_network_peered_cidr_overlaps > 0
```

## Capacity

**One instance is sized for 100 accounts at up to 4 regions each (400 account/region targets)
with the defaults** — `discovery.concurrency` 4 and a 10-minute `resyncInterval`. At about 1.5 s
per target, a full sync of 400 targets takes about 150 s of discovery: a quarter of the
interval, which leaves the rest as headroom for the first sync, which writes every object, and
for accounts that EC2 throttles, whose calls are retried for about 17 s instead of 1.5 s.
`make test-scale` measures exactly that shape (1,400 VPCs, 5,205 subnets, fake EC2, real
kube-apiserver): 157 s for a full sync when nothing changed — one object written, the scope's
status — 199 s for the first sync, 315 s with a tenth of the accounts throttled, and up to
234 MiB resident, which is why the chart's memory limit is 512Mi.

EC2 rate limits are per account and per region, and discovery sends each one at most one
request at a time, 3 or 4 per sync — serving more accounts does not bring any single account
closer to its limit. The limit is wall clock, so it scales with concurrency: for 300 accounts ×
4 regions, set `discovery.concurrency` to 12. The cap is one for the whole instance, however
many `NetworkScope`s share it. An account that is throttled anyway (by whatever else calls EC2
there) is backed off and retried on its own schedule, stays in the inventory with its last
known state, and shows up as `hs_target_throttled` rather than as unreachable.

The arithmetic, the measurements, the API cost per sync and the memory side are in
[docs/operations/limits.md](docs/operations/limits.md#accounts-and-regions-per-instance).

## Documentation

| | |
|---|---|
| [Install guide](https://hypersurgery.dev/docs/) | The getting-started path above, on one page |
| [Chart README](charts/subnet-operator/README.md) | Every value, permissions, webhooks and their certificates, the dashboard app |
| [API reference](docs/reference/api.md) | Every field of `network.hypersurgery.dev/v1`, generated from the Go types |
| [Google Cloud](docs/gcp.md) | The GCP provider of 2.0: identities, service accounts, roles, tag keys and values, a first scope |
| [Azure](docs/azure.md) | The Azure provider of 3.0: Workload ID, identities per subscription, roles, subnet ownership on the virtual network and its tag budget, change events, a first scope |
| [IAM reference](docs/reference/iam.md) | Every permission of the AWS, GCP and Azure roles in `deploy/`, and the call that needs it |
| [Examples](examples/) | Manifests and values to copy, all applied by the tests |
| [Operations](docs/operations/README.md) | Runbook for every alert, failure modes, limits of one instance, upgrades and rollback |
| [Audit trail](docs/audit.md) | The JSON audit stream, field by field |
| [Threat model](docs/security/threat-model.md) | Identities, trust boundaries, threats and mitigations |
| [Policy](docs/policy.md) · [API compatibility](docs/api-compatibility.md) | Versioning, deprecation, supported Kubernetes versions, security fixes; what may change within v1 |
| [OLM](docs/olm.md) | Installing through the Operator Lifecycle Manager |
| [Releasing](docs/release.md) | How a release is cut |
| [ADRs](docs/adr/) | Design decisions: [allocation](docs/adr/0001-allocation-backend.md), [multi-cloud model](docs/adr/0002-multi-cloud-model.md) |

## Development

Requires Go (see `go.mod`) and make.

```sh
make test    # unit tests + envtest (real kube-apiserver and etcd, fake AWS)
make lint    # golangci-lint with kube-api-linter
make run     # run against the current kubeconfig with local AWS credentials
make test-e2e  # Kind cluster + Moto (AWS API emulator); needs Docker
make test-upgrade  # install the latest release, upgrade to this checkout, check nothing was lost
make test-e2e-certmanager  # the webhooks with cert-manager, kustomize and chart: admission, conversion, a new CA
make test-scale  # 400 account/region targets against a fake EC2, about 15 minutes
```

The e2e suite builds the operator image, loads it into Kind, starts [Moto](https://github.com/getmoto/moto)
on the Kind network, seeds VPCs and subnets into a hub and a spoke account (reached with AssumeRole)
and checks the mirrored objects, resync deletion, failed targets, change events delivered
through SQS and metrics.
LocalStack is not used because its images now require a paid auth token.
`KIND_NODE_IMAGE` runs either suite on another Kubernetes version; CI runs the oldest and newest
supported ones (see [docs/policy.md](docs/policy.md#kubernetes-versions)).

To run the operator against any AWS-compatible endpoint, set `AWS_ENDPOINT_URL`.

Layout: `api/v1` (the `network.hypersurgery.dev` CRDs, whose reference `make api-docs` generates
into `docs/reference/api.md`; `api/v1beta1` is the deprecated version and its conversion), `internal/controller` (sync loops), `internal/crdversions` (the move of
stored objects to v1 and the CRDs' conversion),
`internal/migration` (`migrate-manifests` for manifests of the removed `aws.hypersurgery` group,
and the guard against old objects 0.8 never migrated), `internal/provider` (the provider
interface and registry every cloud plugs into, and in `providertest` the contract each must pass),
`internal/cloud/aws` (the AWS provider: EC2 discovery and writes, and in `events` its SQS change
events), `internal/sheets` (Google Sheet export), `internal/inventory` (cloud-neutral model),
`internal/metrics`.
Packaging lives in `charts/subnet-operator` (`make helm-lint` renders it; `make helm-crds`
refreshes the chart's copy of the CRDs), AWS-side templates in `deploy/`, examples in `examples/`.

## Goals

1. **Inventory (read).** Discover every VPC and subnet across accounts and regions: CIDR, AZ,
   free IPs, utilization, owner, environment, tier. AWS tags are the source of truth.
2. **Compliance.** Report untagged or ownerless subnets, CIDR overlaps between VPCs
   (peering / Transit Gateway), subnets near exhaustion, and tag drift.
3. **Allocation (write).** A team requests a subnet (`SubnetClaim`); the operator picks a free
   CIDR in the VPC, creates the subnets and tags them.

## Contributing

Reports from a real AWS organization, Google Cloud project or Azure subscription are the most useful thing right now: CI exercises the
operator against an emulator, not a real account, and has not had a conformance run against
one yet, on AWS, on GCP or on Azure. See [CONTRIBUTING.md](CONTRIBUTING.md) for
how to run the tests and what conventions to keep, [GOVERNANCE.md](GOVERNANCE.md) for how
decisions are made, [SECURITY.md](SECURITY.md) to report a vulnerability privately, and the
[threat model](docs/security/threat-model.md) for what the operator trusts and why.

## License

Apache-2.0, see [LICENSE](LICENSE). The project follows the
[CNCF Code of Conduct](CODE_OF_CONDUCT.md).

## Non-goals

- Deleting subnets, or anything else in the cloud, or removing a tag. Deleting a claim or a zone
  of a claim leaves the subnet in place; deletion is always manual. That includes cleaning up
  after itself on Azure: the ownership entry of a subnet that no longer exists
  (`hs-subnet-<name>` on its virtual network) is counted and listed by the operator and removed
  by you ([how](docs/azure.md#orphaned-ownership-entries)).
- Managing resources Terraform owns. The operator writes only to subnets it creates and to the
  resources an import names; the auto-import policy's `skip` rules keep it away from resources
  tagged or created by Terraform.

## Architecture

- Go, kubebuilder / controller-runtime, aws-sdk-go-v2, Helm chart.
- **Hub and spoke.** One operator in a hub account reaches spoke accounts via
  EKS Pod Identity (or IRSA) → `sts:AssumeRole` into a role deployed to every account by
  CloudFormation StackSets. Read-only role first; the write role is separate and opt-in.
- **Change detection.** Periodic full resync plus near-real-time events:
  CloudTrail (`CreateSubnet`, `DeleteSubnet`, `CreateTags`, `DeleteTags`, ...) → EventBridge
  → SQS in the hub account → operator, which resyncs only the affected account/region. On GCP,
  Cloud Audit Logs → log sink → Pub/Sub → operator.
- **Allocation.** A built-in first-fit allocator over the VPC's CIDR blocks, which skips existing
  subnets and every other claim's reservations; AWS rejecting a CIDR someone took in the meantime
  is the last line against races. Amazon VPC IPAM was considered and is not implemented
  ([ADR 0001](docs/adr/0001-allocation-backend.md)).
- **Providers.** Each cloud plugs into a provider interface and registry (`internal/provider`)
  and has to pass the same contract tests: AWS, GCP from 2.0 and Azure from 3.0
  ([ADR 0002](docs/adr/0002-multi-cloud-model.md), [GCP guide](docs/gcp.md),
  [Azure guide](docs/azure.md)).

### CRDs

All in `network.hypersurgery.dev/v1` (also served, deprecated, as `v1beta1`):

| Kind | Scope | Purpose |
|---|---|---|
| `NetworkScope` | Cluster | Provider, accounts with their roles, regions, network selector, required tags, the namespaces that may use it, resync interval |
| `Network` | Cluster | Observed network (AWS VPC, GCP VPC network): CIDRs, owner, subnet count, free IPs, CIDR overlaps with other networks; on GCP its peerings and which of its subnetworks' ranges overlap |
| `Subnet` | Cluster | Observed subnet: CIDR, zone, free IPs, utilization, tags, public/private, missing tags |
| `SheetExport` | Cluster | Optional read-only mirror of a scope in a Google Sheet |
| `SubnetClaim` | Namespaced | Desired subnets: prefix length, zones, tags, target network; reserved and optionally created |
| `ResourceImport` | Namespaced | Tags an existing network or subnet to take it under management |

Every field is in the [API reference](docs/reference/api.md).
`Network` and `Subnet` objects are named after their AWS IDs, labelled with
`network.hypersurgery.dev/{scope,provider,account,region,network}` and owned by their `NetworkScope`.
A subnet is public when its route table (explicit, or the VPC main table) has a default route
to an internet gateway.

### Outputs

- `kubectl get hssubnet -o wide`
- Prometheus metrics, alerts and a Grafana dashboard (utilization, free IPs, alert at 80%)
- A Kubernetes Event and a JSON audit line for every import, allocation and policy decision
- Optional read-only Google Sheet export for people used to the spreadsheet

## Tag schema

| Tag | Example | Meaning |
|---|---|---|
| `hs/managed` | `true` | In scope of the operator |
| `hs/owner` | `team-payments` | Owning team |
| `hs/env` | `prod` | Environment |
| `hs/tier` | `private` / `public` / `db` | Purpose |
| `hs/managed-by` | `subnet-operator` / `terraform` | Who owns the lifecycle: the operator sets `subnet-operator` on subnets it creates |
| `hs/claim` | `payments/web` | Set by the operator on subnets it creates: the `SubnetClaim` (`<namespace>/<name>`) they belong to |
| `hs/team` | `payments` | Set by the operator on AWS subnets it creates for a claim labelled `network.hypersurgery.dev/team` (from 3.3), so that tag selectors such as Karpenter's `subnetSelectorTerms` find a team's subnets |

These are the defaults. The keys of owner, environment and tier are set per scope
(`spec.tagKeys`), as are the managed-tag selector (`spec.networkSelector`) and the tags a subnet
must carry (`spec.requiredSubnetTags`). AWS Organizations Tag Policies can enforce the schema; the
operator reports subnets that break it (`hs_subnet_missing_required_tags`).

## Subnets on demand

A `SubnetClaim` asks for one subnet per availability zone. The operator reserves free CIDRs
in the VPC (first fit, lowest address first, skipping existing subnets and other claims'
reservations) and, in `Create` mode, creates the subnets with the organization's tags:

```yaml
apiVersion: network.hypersurgery.dev/v1
kind: SubnetClaim
metadata:
  name: payments
  namespace: default
spec:
  scopeRef: organization
  account: "222222222222"
  region: eu-central-1
  networkID: vpc-0aa11bb2cc33dd44e
  prefixLength: 24
  zones: [eu-central-1a, eu-central-1b, eu-central-1c]
  owner: team-payments
  env: prod
  tier: private
```

`status.allocations` lists the CIDR, and once created the subnet ID, per subnet (named after
`namePrefix` and the zone, e.g. `payments-a`); the `Allocated`
and `Ready` conditions say how far the claim got. Subnets are tagged `hs/owner`, `hs/env`,
`hs/tier`, `hs/managed-by=subnet-operator` and `hs/claim=<namespace>/<name>`; the last one
lets the operator adopt a subnet it created even if the claim's status was lost. (On GCP the
claim tag `hs-claim` is optional and off by default, `spec.gcp.claimTag`; a claim finds its
subnetwork by name there. See [docs/gcp.md](docs/gcp.md#5-tag-keys-and-values).)

From 3.3, a claim with the label `network.hypersurgery.dev/team: payments` also gives its AWS
subnets the tag `hs/team=payments` (over an `hs/team` in `spec.tags`), so that a Karpenter
`EC2NodeClass` can select a team's subnets by tag; subnets created before the label was set keep
the tags they were created with, and on GCP and Azure the label only labels the claim. And the
allocator never hands out a CIDR from a forbidden range: `--forbidden-cidrs`
(`allocation.forbiddenCIDRs` in the chart), empty by default. A VPC whose subnets a VPN such as
Tailscale routes should forbid `100.64.0.0/10`, the shared address space Tailscale gives its
devices, so that a subnet never collides with the VPN that routes to it. A claim that only fits
in a forbidden range is refused, naming the range.

The rules that keep this safe:

- **Writes are off by default.** The manager needs `--enable-writes` (`writes.enabled` in the
  chart) before any claim creates anything. Without it claims are still allocated, and the
  `Ready` condition says `WritesDisabled`.
- **A separate write role.** Discovery keeps its read-only role; creation uses
  `spec.accounts[].aws.writeRoleARN`, deployed from
  [`deploy/iam/spoke-write-role.cfn.yaml`](deploy/iam/spoke-write-role.cfn.yaml) only to the
  accounts that allow it. That role cannot delete subnets.
- **Only the namespaces a scope allows.** `spec.namespaceSelector` on the `NetworkScope` names
  the namespaces whose claims and imports may use its roles; a claim from anywhere else is
  refused by the webhook, or with `NamespaceNotAllowed` in its status, and never reaches AWS.
  Without a selector no namespace may; `{}` allows every namespace, and the operator warns about
  it. Who should hold `create` on claims and imports is in the
  [chart README](charts/subnet-operator/README.md#permissions).
- **Nothing is ever deleted.** Deleting a claim leaves its subnets in AWS; removing a zone from
  a claim leaves that subnet too.
- **Conflicts resolve themselves.** If someone takes a reserved CIDR before the subnet is
  created, AWS rejects it, the reservation is dropped and the next pass picks another one.
- **`mode: Allocate` for Terraform-first teams.** The operator only reserves the CIDRs; Terraform
  creates the subnets from `status.allocations`.

## Taking resources under management

Discovery does not stop at the tag selector. With `discoverUnmanaged` (on by default) the
operator also lists the VPCs the selector leaves out and their subnets, and reports them as
counts, status and metrics — not as objects, because they are not managed. That is what makes
`kubectl get networkscopes` show a non-zero `UNMANAGED` column, and what the
`UnmanagedNetworkResource` alert fires on.

A `ResourceImport` takes one of them under management:

```yaml
apiVersion: network.hypersurgery.dev/v1
kind: ResourceImport
metadata:
  name: subnet-04d1c2b3a4e5f607-import
  namespace: default
spec:
  scopeRef: organization
  account: "333333333333"
  region: eu-central-1
  resourceID: subnet-04d1c2b3a4e5f607
  tags:
    hs/managed: "true"
    hs/owner: team-data
  requestedBy: anton (ticket NET-412)
  dryRun: false
```

The operator applies exactly those tags with `ec2:CreateTags` and does nothing else: the
resource keeps its configuration and every tag the import does not name. A tag the import
does name is set to the import's value even if the resource already had another one — that is
how `CreateTags` works — so the webhook warns when an import would change a value the
inventory shows. Running the same import twice changes nothing. A role holding only `ec2:CreateTags` is enough, so imports can
be allowed in accounts where subnet creation is not.

### The auto-import policy

The alternative to importing by hand is letting the scope do it. The CloudTrail event that
tells the operator a subnet was created also says *who* created it, so the tags can usually be
worked out without asking anybody:

```yaml
spec:
  autoImport:
    mode: DryRun                    # Off | DryRun | Apply
    namespace: platform
    fromCreator:                    # 1. who made it
      - principalPrefix: "arn:aws:sts::222222222222:assumed-role/payments-"
        tags: { hs/owner: team-payments }
    inheritFromNetwork: [hs/owner, hs/env]   # 2. the network (VPC) it lives in
    accountDefaults:                     # 3. the account it is in
      - account: "111111111111"
        tags: { hs/owner: team-platform }
    skip:
      - tagKey: managed-by
        tagValue: terraform
      - principalPrefix: "arn:aws:sts::222222222222:assumed-role/terraform-"
    requiredTags: [hs/owner]
```

The three sources are tried in that order and the first match wins. The policy's output is an
ordinary `ResourceImport`, so a decision it took and an import somebody wrote by hand travel
exactly the same path and leave the same audit trail (`kubectl get resourceimports -A` shows
who asked, `spec.requestedBy` names the creator the tags came from, and the
`network.hypersurgery.dev/created-by` annotation names the Kubernetes identity that created the
import — the operator's own service account for the policy's imports).

The creator is known on AWS (CloudTrail) and, with change events, on GCP (audit logs). **On
Azure it is not**, an accepted limitation of 3.0: an Event Grid resource event does not say
whether a write created the resource or updated it, so `fromCreator` rules, and `skip` rules
with a `principalPrefix`, never match in an Azure scope. Such a scope is accepted, with a
warning from the webhook; `inheritFromNetwork`, `accountDefaults` and `skip` rules by tag are
what apply there.

Five rules keep it from being a surprise:

- **Dry run first.** In `DryRun` the objects are created with `dryRun: true`, so a day of
  decisions can be read before anything in AWS changes.
- **Nothing owner-less is tagged.** If no rule resolves `requiredTags`, the resource stays
  unmanaged and the alert asks a human. Guessing an owner is worse than admitting there is none.
- **Terraform is left alone**, by tag or by the principal that created the resource.
- **Existing tags win.** A value the resource already carries beats one a rule inferred, so the
  policy only adds the tags that are missing (plus the managed tag, which is what imports it)
  and never reassigns a resource somebody already tagged.
- **Writes stay opt-in.** Without `--enable-writes` the imports are created and stay `Pending`,
  saying why.

## Terraform coexistence

Most existing VPCs and subnets are managed by Terraform. Rules:

- Terraform-owned resources are observed, never mutated.
- Operator-created subnets carry `hs/managed-by=subnet-operator` and must be excluded from
  Terraform (no `aws_subnet` resources for them; data sources select by tags).
- Option for Terraform-first teams: `mode: Allocate` only reserves a CIDR (written to the claim
  status); Terraform creates the subnet.

## Roadmap

| Phase | Content | Outcome |
|---|---|---|
| 0. Discovery ✅ | Map spreadsheet columns to tags, agree on tag schema, ADR on allocation backend | Tag schema, ADRs |
| 1. Read-only MVP ✅ | Multi-account and multi-region discovery, `VPC`/`Subnet` CRDs (now `Network`/`Subnet`), compliance findings, metrics | Spreadsheet no longer needed for viewing |
| 2. Scale out ✅ | Kind + Moto e2e, EventBridge → SQS events, Google Sheet export, Grafana dashboard, Helm chart | Near-real-time org-wide view |
| 3. Allocation ✅ | `SubnetClaim`, built-in first-fit allocator, opt-in creation behind a write role, route table association, Allocate mode for Terraform | Subnets on demand |
| 3b. Onboarding ✅ | Unmanaged discovery, `ResourceImport`, auto-import policy with creator attribution from CloudTrail | Nothing stays unowned by accident |
| 4. Hardening ✅ | Admission webhooks, audit trail, HA, namespaced Secret access, signed image and chart, alerts that notice silence, throttling backoff, live dashboard, upgrade tests, measured capacity, threat model, namespace-scoped writes, authenticated creator in the audit trail. Open: a conformance run against a real AWS organization | Production |
| 5. Cloud-neutral API ✅ | `network.hypersurgery.dev/v1beta1` with the provider as a field, operator-driven migration from `aws.hypersurgery` and the project renamed to `subnet-operator` (0.8); a provider registry, provider-neutral metrics, provider contract tests and the old group removed (0.9) ([ADR 0002](docs/adr/0002-multi-cloud-model.md)) | One API for every cloud |
| 6. 1.0 ✅ | `v1` API with a [compatibility promise](docs/api-compatibility.md) and a generated [reference](docs/reference/api.md), stored objects moved to v1 by the operator, a conversion webhook, the 0.9 deprecations removed, an OLM bundle, the [support policy](docs/policy.md) in full. Open: a conformance run against a real AWS organization | Stable |
| 7. GCP (2.0) ✅ | Provider for GCP projects, added to the `v1` API; provider-dependent ownership tag keys (`hs-*` on GCP), the breaking change of 2.0, with an upgrade guide. Discovery (#46), writes (#47), credentials (#48), change events through Cloud Audit Logs and Pub/Sub (#49), [docs](docs/gcp.md) (#51), an optional claim tag and overlaps between GCP networks. Open: a conformance run against a real project (#50) | GCP next to AWS |
| 8. Azure (3.0) ✅ | Provider for Azure subscriptions, added to the `v1` API; subnet ownership kept on the parent virtual network; no breaking change. Discovery (#52), writes within the tag budget (#53), credentials through Workload ID with identities per subscription (#54), change events through Event Grid and a Storage queue (#55), [docs](docs/azure.md), the chart's Azure scope and the dashboards (#57). Open: a conformance run against real subscriptions (#56); no creator attribution on Azure | Same UX across clouds |

## Safety

- Read-only by default; subnet creation and tagging only with `--enable-writes` and a separate write role.
- A scope's write roles are limited to the namespaces its `namespaceSelector` selects; a scope
  without one lends them to no namespace.
- The audit trail records the authenticated Kubernetes user behind every claim and import
  (`created_by`), which nobody applying an object can choose.
- Imports never remove a tag. The auto-import policy only adds the tags a resource is missing
  and never tags a resource whose owner it cannot name; an import written by hand that changes
  an existing value gets a warning.
- The operator never deletes cloud resources and never removes a tag; leader election keeps one
  writer at a time. On Azure, where a subnet's ownership is a tag on its virtual network that
  outlives the subnet, `manager azure-orphaned-entries` finds such entries with a read and
  prints the `az` commands that remove them; it runs none of them, and has no flag that writes.
- CIDR conflicts are caught by AWS and resolved by reallocating.
- Identities, trust boundaries, threats and what mitigates them are in the
  [threat model](docs/security/threat-model.md).
