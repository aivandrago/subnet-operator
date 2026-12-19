# Testing against AWS Emulator

`test/emulator` runs the AWS provider and the operator's reconcilers against
[AWS Emulator](https://github.com/aws/aws-emulator), the local emulator of the AWS APIs that AWS
publishes under CC0. It sits between the two suites that were there before it:

- the unit tests and envtest (`make test`) run the provider against an in-memory EC2;
- the e2e suite (`make test-e2e`) runs the operator in Kind against
  [Moto](https://github.com/getmoto/moto).

What the emulator adds is IAM. It evaluates the identity and trust policies of the caller, so
the roles here carry the policies this repository ships in [`deploy/iam`](../deploy/iam), and a
call those policies leave out is refused as it would be on AWS. It also checks SigV4 signatures
with the keys of each run, and keeps EC2, STS and SQS state for the length of the run.

The suite is a pilot (#149): CI runs it on every pull request that is not site-only, in a job
that does not fail the build.

## Running it

```sh
make test-emulator
```

This needs Docker, `make`, `curl` and Go. It builds the emulator's image the first time
(about a minute; AWS publishes no image, see below), downloads the envtest binaries into
`bin/` as `make test` does, and then:

1. starts one emulator container on a free local port, with telemetry off;
2. waits for `GET /__admin/health`;
3. points the AWS SDK at it through the environment only, the way the operator's own
   `config.LoadDefaultConfig` reads it: `AWS_ENDPOINT_URL`, `AWS_CA_BUNDLE` (the emulator's
   self-signed CA for this run), `AWS_SHARED_CREDENTIALS_FILE` (this run's keys), an empty
   `AWS_CONFIG_FILE`, `AWS_REGION=us-east-1`. Credentials of your own are unset first;
4. runs `go test -tags=emulator ./test/emulator/`;
5. stops and removes the container, whatever the tests did.

The suite itself takes a few seconds. To run something else against a fresh emulator, call the
script directly with the two pins of the Makefile in the environment, for example
`hack/emulator/run.sh aws ec2 describe-vpcs` with `EMULATOR_VERSION` and `EMULATOR_RPM_SHA256`
set as `make test-emulator` sets them.

## The version pin

| What | Pin |
|---|---|
| Emulator | 1.0.583 (commit `616e510b6c9fc5a742ae081415d2f4cf49efcb62`, released 2026-11-23) |
| Package | `aws-emulator-1.0.583-1-x86_64.rpm`, sha256 `4be0b40c68e402c3a5e107099fa8ff6344f5cf78d8871eaff48bcf931e4e0d63` |
| Base image | `public.ecr.aws/amazonlinux/amazonlinux:2023.12.20261112.0-minimal`, by digest |

AWS publishes the emulator as Linux packages, not as an image, and its user guide gives a short
Dockerfile that installs the package. [`hack/emulator/Dockerfile`](../hack/emulator/Dockerfile)
is that Dockerfile with every input pinned: the base image by digest, the package by version
and sha256 (Docker refuses a download whose checksum differs). The package's GPG signature
was checked against the AWS key (fingerprint `98BC F336 A3BE 53B7 34E9 67C5 2E5B F49B D940 F624`)
when it was pinned. Building the emulator from source is not an option for CI: it needs about
100 GB of disk.

To move to a newer release, change `EMULATOR_VERSION` and `EMULATOR_RPM_SHA256` in the
Makefile together, and `emulatorCommit` in `test/emulator/suite_test.go`, which the skip
messages link into. The image tag carries both, so a runner builds the new image once.

## Telemetry is off

The emulator reports usage telemetry to AWS by default. It is off here three times over: the
image sets `EMULATOR_TELEMETRY=off`, `hack/emulator/run.sh` passes `-e EMULATOR_TELEMETRY=off`
and starts the emulator with `--telemetry off`, which wins over every other setting. The
emulator's startup line, which the script prints, says so:
`This emulator collects usage and error telemetry: disabled (via EMULATOR_TELEMETRY=off)`.
Keep it that way in anything else that starts the emulator.

## What is covered

| Test | What it checks | Calls |
|---|---|---|
| `TestProviderContract` | The provider contract (#45), the same one the in-memory EC2 and Moto run: discovery shape, selectors, unmanaged resources, subnet creation, CIDR conflicts, ownership writes, tag rules, and the account's own read and write roles with the policies of `deploy/iam/spoke-*-role.cfn.yaml` (assumed with an external ID, and refused once revoked) | STS GetCallerIdentity, AssumeRole; EC2 DescribeVpcs, DescribeSubnets, DescribeRouteTables, CreateSubnet, CreateTags |
| `TestDiscoveryTellsPublicFromPrivate` | A subnet on a route table with a default route to an internet gateway is public, one on the main route table private | CreateInternetGateway, AttachInternetGateway, CreateRouteTable, CreateRoute, AssociateRouteTable |
| `TestCreateSubnetWithClaimOptions` | `CreateSubnet` with the claim's AWS options: tags, MapPublicIpOnLaunch, route table association; discovery then reports the subnet public | CreateSubnet, ModifySubnetAttribute, AssociateRouteTable |
| `TestCreateSubnetConflicts` | A taken CIDR and one outside the VPC are `ErrCIDRConflict` | CreateSubnet |
| `TestDeletedSubnetLeavesDiscovery` | A subnet deleted in EC2 is gone from the next discovery | DeleteSubnet |
| `TestImportTagsAdd` | An import's ownership write adds tags and keeps the others | CreateTags, DescribeTags |
| `TestDiscoveryThroughAssumedRole` | Discovery through a role with its external ID; the wrong external ID is `AccessDenied`, not throttling | AssumeRole |
| `TestOperatorPolicyCoversWhatTheOperatorCalls` | The operator running as a role with exactly `deploy/iam/operator-policy.json`: discovers its own account, assumes the spoke read role, consumes its events queue (ReceiveMessage, and DeleteMessageBatch under `sqs:DeleteMessage`), and may neither write with its own role nor read another queue | STS, EC2, SQS |
| `TestChangeEventsReachThePoller` | The provider built from `--events-queue-url` long-polls the queue, hands a CreateSubnet event to the inventory as a changed target and a creation, counts every message by what it was, and deletes all of them, malformed ones included | SQS CreateQueue, SendMessage, ReceiveMessage, DeleteMessageBatch, GetQueueAttributes |
| `TestReconcileAgainstTheEmulator` | The NetworkScope and SubnetClaim reconcilers on envtest's API server and the emulator, nothing faked: the scope mirrors the VPC and its public subnet, a claim in Create mode creates two subnets in EC2 and reports them ready, the sync its notification triggers mirrors them, and a subnet deleted in EC2 leaves the inventory | all of the above |

Security groups are not in the suite: the operator never calls the security group APIs.

## What is skipped, and why

A test that meets a gap of the emulator skips, naming the gap and linking the emulator's own
issue file at the pinned commit, so the job stays green and the gap stays in its log. A skip
is only ever for a gap the emulator shows at run time; where the suite can tell, it checks what
the emulator itself reports first (for example, that DescribeRouteTables shows the route
CreateRoute made) and runs the operator's assertions in full whenever it does.

| Test | Status at 1.0.583 | Reason |
|---|---|---|
| `TestEC2CallReachesTheQueueThroughEventBridge` | skipped | The emulator publishes no "AWS API Call via CloudTrail" event to EventBridge for any service, so the rule of `deploy/events` never fires on a real EC2 call: [20261119T154334Z-cloudtrail-dynamodb-events-sqs-no-aws-api-call.md](https://github.com/aws/aws-emulator/blob/616e510b6c9fc5a742ae081415d2f4cf49efcb62/issues/things-that-do-not-work/20261119T154334Z-cloudtrail-dynamodb-events-sqs-no-aws-api-call.md). `TestChangeEventsReachThePoller` puts the envelope on the queue itself, as the Moto e2e does |
| `TestOperatorPolicyCoversWhatTheOperatorCalls/may_not_assume_a_role_the_policy_does_not_name` | skipped | The emulator lets a caller assume a same-account role whose trust policy names the account, although the caller's own policy does not allow `sts:AssumeRole` on it; AWS refuses that. No issue is filed for it upstream at the pinned commit. With one account (`000000000000`), the cross-account case the operator policy is written for cannot be shown either |
| `TestProviderContract/reports_unknown_IP_usage_as_unknown,_not_as_zero` and the throttling and access-denied parts of the contract | skipped by the contract | The emulator cannot hide a subnet's free addresses or throttle on demand; the in-memory EC2 of the unit test covers them |
| Route table reads ([20261104T062058Z…route-table-reads-lose-routes](https://github.com/aws/aws-emulator/blob/616e510b6c9fc5a742ae081415d2f4cf49efcb62/issues/things-that-do-not-work/20261104T062058Z-ec2-route-table-reads-lose-routes-associations-blackhole.md)), CreateRoute ([20261104T062058Z…createroute-refuses-a-valid-route](https://github.com/aws/aws-emulator/blob/616e510b6c9fc5a742ae081415d2f4cf49efcb62/issues/things-that-do-not-work/20261104T062058Z-ec2-createroute-refuses-a-valid-route-and-authors.md)) | run, pass | Both issue files are still open at the pinned commit, but the routes and associations the suite makes are read back correctly. The public-subnet tests skip with these links if a later version regresses |
| CreateSubnet stub ([20261022T193451Z-ec2-createsubnet-stub.md](https://github.com/aws/aws-emulator/blob/616e510b6c9fc5a742ae081415d2f4cf49efcb62/issues/things-that-do-not-work/20261022T193451Z-ec2-createsubnet-stub.md)) | run, pass | The file is still under things-that-do-not-work, but CreateSubnet works, including tags on create and the CIDR conflict errors |
| Route table gateway associations ([20261117T164306Z](https://github.com/aws/aws-emulator/blob/616e510b6c9fc5a742ae081415d2f4cf49efcb62/issues/things-that-do-not-work/20261117T164306Z-ec2-route-table-gateway-associations-are-unimplemented-and.md)) | not used | The operator associates route tables with subnets only, never with a gateway |

## In CI

The `emulator` job of [`.gitea/workflows/ci.yml`](../.gitea/workflows/ci.yml) runs
`make test-emulator` on the `operator` runner, after `changes` and only when a change is not
site-only. It is not a gate: the suite's step has `continue-on-error`, so a failure leaves a
warning and the step's log, never a red combined status. The job times out after 15 minutes.
The only network it needs is the first build of the pinned image on a runner, which downloads
the base image and the package; after that, the image is reused.
