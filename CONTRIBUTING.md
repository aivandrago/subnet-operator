# Contributing

Thanks for looking. This is a young project, so the fastest way to help is to run it against
your own accounts and say what broke or what was confusing.

## What is most useful right now

- **Running it.** The operator has been exercised against [Moto](https://github.com/getmoto/moto)
  in CI, not against a real AWS organization. Reports from a real one — especially with many
  accounts, unusual tagging conventions or a strict Terraform setup — are worth more than code.
- **Feedback on the API** (`network.hypersurgery.dev/v1`, which only grows from 1.0 on, see
  [docs/api-compatibility.md](docs/api-compatibility.md)): the tag schema, `SubnetClaim`,
  `ResourceImport` and the auto-import policy.
- **The Google Cloud and Azure providers.** The API and the inventory model are cloud-neutral
  and a provider plugs into a registry (`internal/provider`, with a contract suite in
  `providertest`); the AWS provider is complete and the GCP provider (2.0) discovers, creates
  subnetworks, binds tags and receives change events (`internal/cloud/gcp`). The Azure provider
  (3.0, `internal/cloud/azure`, [guide](docs/azure.md)) discovers, creates
  subnets, writes ownership on the virtual network, reaches each subscription with identities of
  its own and receives change events; what is open is a run against real subscriptions (#56),
  which is where a report from yours would help most
  ([policy](docs/policy.md#major-releases-and-new-providers)). Each provider runs the contract
  suite against a fake or an emulator of its cloud's API: an in-memory EC2 and Moto for AWS,
  and `gcpfake` and `azurefake`, which the real Google and Azure SDK clients talk to over HTTP.
  The design is [ADR 0002](docs/adr/0002-multi-cloud-model.md).

## Opening an issue

Say what you expected and what happened. For anything about discovery, the output of
`kubectl get nscope <name> -o yaml` (redact account IDs if you like — the shape matters,
not the numbers) answers most questions on its own. For a suspected wrong CIDR allocation,
include the VPC's CIDRs and the subnets that already exist in it.

## Changes

1. Open an issue first for anything that changes the API or adds a CRD. Everything else can go
   straight to a pull request.
2. `make test` runs unit tests and envtest; `make lint` runs golangci-lint with the
   Kubernetes API linter; `make test-e2e` runs the suite in Kind against Moto and needs Docker.
   All three run in CI on every pull request.
   `make test-emulator` runs the AWS provider and the reconcilers against AWS Emulator in
   Docker, with the IAM policies of `deploy/iam` evaluated; CI runs it on pull requests without
   failing the build ([Testing against AWS Emulator](docs/testing-emulator.md)).
   `make test-e2e-certmanager` is a second deployment in Kind, with cert-manager: the kustomize
   install with its `[WEBHOOK]` and `[CERTMANAGER]` sections and the chart with
   `webhook.certificate.certManager=true`, each checked for admission, conversion and a
   certificate issued again under a new CA, during which no pod may serve a certificate the
   CRDs' conversion does not trust. Run it when you change the chart's webhook
   templates, `config/` or `internal/crdversions`: CI runs it on pushes to `master` and weekly,
   not on pull requests ([what CI tests](docs/policy.md#the-cert-manager-test)).
   The e2e suite runs on Linux and on macOS (Apple silicon, Docker under colima). It needs
   Docker, `make`, `curl` and Go; `make` fetches its own Kind, kubectl and Helm into `bin/`.
   Each concurrent run adds a Kind node and a Moto container to the Docker host. Every run is
   named by `KIND_CLUSTER` (cluster, Moto container, manager image tag), so parallel runs on
   one Docker host do not collide, and `make cleanup-test-e2e KIND_CLUSTER=...` removes
   whatever an interrupted run left behind.
3. Changes to `api/` need `make manifests generate`, `make helm-crds` so the chart's copies
   of the CRDs match, and `make api-docs` so the [API reference](docs/reference/api.md) does.
   CI fails if any of them drift.
4. Documentation is checked too: `make test` fails on a relative link or an `#anchor` in the
   Markdown or on the site (`site/`) that points nowhere (`test/docs`), and on a metric, alert or
   runbook section the docs name that does not exist (`internal/metrics`). A change of
   behaviour updates the page that describes it in the same pull request.
5. Commit messages: a short imperative subject, then why the change exists, not what the diff
   already shows. English.

## Conventions worth knowing

- **Tags are the source of truth, not the CRDs.** Anything that would turn a CRD into a second
  inventory people have to maintain by hand is the wrong direction.
- **The operator never deletes a cloud resource,** and it never writes at all unless
  `--enable-writes` is set and a separate write role exists. Keep it that way: read paths and
  write paths use different IAM roles on purpose.
- **Degrade honestly.** An account that cannot be reached is reported, not erased; the last
  known state stays, and status conditions say why.
- New behaviour comes with a test that fails without it. Tests are also documentation — name
  them after the behaviour, not the function.

## Security

Please do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).

## License and sign-off

The project is Apache-2.0. Contributions are accepted under the same license, with a
[Developer Certificate of Origin](https://developercertificate.org/) sign-off:

```sh
git commit -s -m "..."
```

That line certifies you wrote the change or have the right to submit it. Add yourself to
[CONTRIBUTORS.md](CONTRIBUTORS.md) in the same pull request.
