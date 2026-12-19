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

package emulator

import (
	"context"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go-v2/service/ec2"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	"hypersurgery.dev/subnet-operator/internal/inventory"
	"hypersurgery.dev/subnet-operator/internal/provider"
	"hypersurgery.dev/subnet-operator/internal/provider/providertest"
)

// The AWS provider passes the provider contract (#45) against the emulator, as it does against
// its in-memory EC2 (internal/cloud/aws) and Moto (test/e2e). Unlike Moto, the emulator
// evaluates IAM, so the clauses about an account's own read and write roles run here, with
// the policies deploy/iam ships. It cannot throttle or hide IP usage on demand, so those
// clauses are skipped by the suite itself and stay covered by the unit test.
func TestProviderContract(t *testing.T) {
	providertest.Run(t, func(t *testing.T) providertest.Fixture { return newContractFixture(t) })
}

type contractFixture struct {
	t        *testing.T
	ec2      *ec2.Client
	provider provider.Provider

	readRole, writeRole, externalID string
}

var _ providertest.Identities = (*contractFixture)(nil)

func newContractFixture(t *testing.T) *contractFixture {
	p, err := awscloud.NewFromEnvironment(context.Background(), awscloud.Options{})
	if err != nil {
		t.Fatalf("build the provider the way the operator does: %v", err)
	}
	return &contractFixture{t: t, ec2: ec2Client(t), provider: p}
}

// AccountWithIdentities creates the account's read and write roles with the policies of
// deploy/iam/spoke-readonly-role.cfn.yaml and spoke-write-role.cfn.yaml. The write role is
// allowed only writes to VPCs and subnets, and the read role only the three Describe calls, so
// a write that gets through went through the write role. The emulator's own user, which the
// operator runs as here, can also discover: the contract's own identity clause needs it.
func (f *contractFixture) AccountWithIdentities(providertest.T) networkv1.Account {
	suffix := unique(f.t)
	suffix = suffix[len(suffix)-8:]
	f.externalID = "contract-" + suffix
	f.readRole = "aso-readonly-" + suffix
	f.writeRole = "aso-write-" + suffix
	return networkv1.Account{ID: account, AWS: &networkv1.AWSAccount{
		RoleARN:      createRole(f.t, f.readRole, f.externalID, shippedPolicy(f.t, "spoke-readonly-role.cfn.yaml")),
		WriteRoleARN: createRole(f.t, f.writeRole, f.externalID, shippedPolicy(f.t, "spoke-write-role.cfn.yaml")),
		ExternalID:   f.externalID,
	}}
}

// RevokeIdentities makes both roles trust nobody, until restore.
func (f *contractFixture) RevokeIdentities(providertest.T) func() {
	setTrust(f.t, f.readRole, f.externalID, false)
	setTrust(f.t, f.writeRole, f.externalID, false)
	return func() {
		setTrust(f.t, f.readRole, f.externalID, true)
		setTrust(f.t, f.writeRole, f.externalID, true)
	}
}

func (f *contractFixture) Provider() provider.Provider { return f.provider }

func (f *contractFixture) Target() inventory.Target {
	return inventory.Target{Provider: networkv1.ProviderAWS, Scope: "contract", Account: account, Region: region}
}

func (f *contractFixture) Zone() string { return region + "a" }

func (f *contractFixture) NetworkRegion() string { return region }

func (f *contractFixture) NetworkCIDRs() bool { return true }

func (f *contractFixture) CreateNetwork(t providertest.T, cidr string, tags map[string]string) string {
	t.Helper()
	return createVPC(t.(*testing.T), f.ec2, cidr, tags)
}

func (f *contractFixture) CreateSubnet(t providertest.T, networkID, cidr string, tags map[string]string) string {
	t.Helper()
	return createSubnet(t.(*testing.T), f.ec2, networkID, cidr, f.Zone(), tags)
}

func (f *contractFixture) MakeIPUsageUnknown(providertest.T, string) bool { return false }

func (f *contractFixture) Fail(providertest.T, providertest.Failure) (func(), bool) {
	return nil, false
}

func (f *contractFixture) InvalidTags() []map[string]string {
	return []map[string]string{
		{"aws:reserved": "x"},
		{strings.Repeat("k", 129): "long key"},
		{"hs/owner": strings.Repeat("v", 257)},
	}
}
