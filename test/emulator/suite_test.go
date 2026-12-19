//go:build emulator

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

// Package emulator runs the AWS provider against AWS Emulator (github.com/aws/aws-emulator):
// the real SDK and wire format, through the same constructors the operator uses
// (config.LoadDefaultConfig, so AWS_ENDPOINT_URL, AWS_CA_BUNDLE and the emulator's credentials
// file come from the environment), against an EC2, STS and SQS that keep state.
//
// `make test-emulator` starts the pinned emulator in Docker with telemetry off, sets that
// environment and runs this package with the `emulator` build tag. See docs/testing-emulator.md.
package emulator

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/ec2"
	ec2types "github.com/aws/aws-sdk-go-v2/service/ec2/types"
	"github.com/aws/aws-sdk-go-v2/service/sts"
)

// emulatorCommit is the commit of the pinned emulator release (EMULATOR_VERSION in the
// Makefile). Gap links point into its issues/ directory at that commit, so a link keeps saying
// what the gap was after the emulator fixes it and moves the file to things-that-now-work.
const emulatorCommit = "616e510b6c9fc5a742ae081415d2f4cf49efcb62"

// gapURL links one of the emulator's own issue files about an API that does not work yet.
func gapURL(file string) string {
	return "https://github.com/aws/aws-emulator/blob/" + emulatorCommit + "/issues/things-that-do-not-work/" + file
}

// skipGap skips a test the emulator cannot run yet, saying which of its gaps stops it. A skip
// is for a gap the emulator has recorded itself, never for an assertion of ours that fails.
func skipGap(t testing.TB, file, why string) {
	t.Helper()
	t.Skipf("emulator gap: %s; %s", why, gapURL(file))
}

// The emulator's known gaps this suite runs into.
const (
	// DescribeRouteTables does not show the routes and associations the calls before it made.
	gapRouteTableReads = "20261104T062058Z-ec2-route-table-reads-lose-routes-associations-blackhole.md"
	// CreateRoute refuses a valid route to an internet gateway.
	gapCreateRoute = "20261104T062058Z-ec2-createroute-refuses-a-valid-route-and-authors.md"
)

// region is where the suite works. The emulator shares one store between its regional
// endpoints, so every test tags what it creates and looks only for its own tags.
const region = "us-east-1"

var (
	// account is the emulator's one account, as STS reports it to the operator.
	account string
)

func TestMain(m *testing.M) {
	if os.Getenv("AWS_ENDPOINT_URL") == "" {
		fmt.Fprintln(os.Stderr, "AWS_ENDPOINT_URL is not set: run this suite with `make test-emulator`, "+
			"which starts the emulator and points the SDK at it (docs/testing-emulator.md)")
		os.Exit(1)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	out, err := sts.NewFromConfig(awsConfig(ctx)).GetCallerIdentity(ctx, &sts.GetCallerIdentityInput{})
	cancel()
	if err != nil {
		fmt.Fprintln(os.Stderr, "the emulator does not answer sts:GetCallerIdentity:", err)
		os.Exit(1)
	}
	account = aws.ToString(out.Account)
	os.Exit(m.Run())
}

// awsConfig is the configuration the operator loads, from the environment only.
func awsConfig(ctx context.Context) aws.Config {
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(region))
	if err != nil {
		panic(fmt.Sprintf("load AWS config: %v", err))
	}
	return cfg
}

func ec2Client(t testing.TB) *ec2.Client {
	t.Helper()
	return ec2.NewFromConfig(awsConfig(t.Context()))
}

// unique is a tag value no other test, and no earlier run against the same emulator, uses.
func unique(t testing.TB) string {
	t.Helper()
	b := make([]byte, 4)
	if _, err := rand.Read(b); err != nil {
		t.Fatal(err)
	}
	name := strings.NewReplacer("/", "-", " ", "-").Replace(strings.ToLower(t.Name()))
	if len(name) > 40 {
		name = name[:40]
	}
	return name + "-" + hex.EncodeToString(b)
}

// tagSpecs turns tags into the specification EC2 takes on a create call; none for no tags,
// because EC2 refuses a specification without any.
func tagSpecs(resource ec2types.ResourceType, tags map[string]string) []ec2types.TagSpecification {
	if len(tags) == 0 {
		return nil
	}
	spec := ec2types.TagSpecification{ResourceType: resource}
	for k, v := range tags {
		spec.Tags = append(spec.Tags, ec2types.Tag{Key: aws.String(k), Value: aws.String(v)})
	}
	return []ec2types.TagSpecification{spec}
}

func createVPC(t testing.TB, api *ec2.Client, cidr string, tags map[string]string) string {
	t.Helper()
	out, err := api.CreateVpc(t.Context(), &ec2.CreateVpcInput{
		CidrBlock: aws.String(cidr), TagSpecifications: tagSpecs(ec2types.ResourceTypeVpc, tags),
	})
	if err != nil {
		t.Fatalf("create VPC: %v", err)
	}
	return aws.ToString(out.Vpc.VpcId)
}

func createSubnet(t testing.TB, api *ec2.Client, vpc, cidr, zone string, tags map[string]string) string {
	t.Helper()
	out, err := api.CreateSubnet(t.Context(), &ec2.CreateSubnetInput{
		VpcId: aws.String(vpc), CidrBlock: aws.String(cidr), AvailabilityZone: aws.String(zone),
		TagSpecifications: tagSpecs(ec2types.ResourceTypeSubnet, tags),
	})
	if err != nil {
		t.Fatalf("create subnet: %v", err)
	}
	return aws.ToString(out.Subnet.SubnetId)
}
