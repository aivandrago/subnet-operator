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
	"errors"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials/stscreds"
	"github.com/aws/aws-sdk-go-v2/service/ec2"
	"github.com/aws/aws-sdk-go-v2/service/sqs"
	"github.com/aws/aws-sdk-go-v2/service/sts"
	"github.com/aws/smithy-go"
	"github.com/go-logr/logr/testr"

	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	"hypersurgery.dev/subnet-operator/internal/cloud/aws/events"
	"hypersurgery.dev/subnet-operator/internal/inventory"
)

// The operator's own role with exactly the policy of deploy/iam/operator-policy.json, the
// one the README tells users to give it: everything the operator does from the hub account
// must get through, under the emulator's IAM, and what the policy leaves out must not.
func TestOperatorPolicyCoversWhatTheOperatorCalls(t *testing.T) {
	ext := "hub-" + unique(t)
	operatorRole := createRole(t, "aso-operator-"+ext[len(ext)-8:], ext, shippedPolicy(t, "operator-policy.json"))
	// The roles the operator policy may assume are named; IAM names are per account, and an
	// earlier run against the same emulator may have left them, which createRole takes over.
	spokeRole := createRole(t, "aws-subnet-operator-readonly", ext, shippedPolicy(t, "spoke-readonly-role.cfn.yaml"))
	otherRole := createRole(t, "aso-not-in-the-policy-"+ext[len(ext)-8:], ext,
		shippedPolicy(t, "spoke-readonly-role.cfn.yaml"))

	admin := awsConfig(t.Context())
	cfg := admin.Copy()
	cfg.Credentials = aws.NewCredentialsCache(stscreds.NewAssumeRoleProvider(sts.NewFromConfig(admin), operatorRole,
		func(o *stscreds.AssumeRoleOptions) { o.ExternalID = aws.String(ext) }))
	d := awscloud.NewDiscovererFromConfig(cfg)

	n := newNetwork(t, "10.30.0.0/16")
	subnet := createSubnet(t, ec2Client(t), n.vpc, "10.30.1.0/24", region+"a", nil)
	own := n.ownTarget

	t.Run("discovers its own account", func(t *testing.T) {
		snap, err := d.Discover(t.Context(), own)
		if err != nil {
			t.Fatalf("discover as %s: %v", operatorRole, err)
		}
		if _, ok := findSubnet(snap, subnet); !ok {
			t.Errorf("subnet %s not discovered", subnet)
		}
	})
	t.Run("assumes the spoke read role", func(t *testing.T) {
		target := own
		target.Identity = awscloud.Identity{RoleARN: spokeRole, ExternalID: ext}
		snap, err := d.Discover(t.Context(), target)
		if err != nil {
			t.Fatalf("discover through %s as %s: %v", spokeRole, operatorRole, err)
		}
		if _, ok := findSubnet(snap, subnet); !ok {
			t.Errorf("subnet %s not discovered through the spoke role", subnet)
		}
	})
	t.Run("may not assume a role the policy does not name", func(t *testing.T) {
		// On AWS a role whose trust policy names the account, not the caller, is assumable only
		// when the caller's own policy allows sts:AssumeRole on it, and operator-policy.json
		// names only the operator's two roles. The emulator lets the operator's role assume
		// otherRole anyway, and has no issue filed for that; with one account, the cross-account
		// case the policy is written for cannot be shown either.
		t.Skipf("emulator divergence with no issue filed upstream at %s: AssumeRole of a role trusting the "+
			"account root is not checked against the caller's identity policy", emulatorCommit[:8])
		target := own
		target.Identity = awscloud.Identity{RoleARN: otherRole, ExternalID: ext}
		_, err := d.Discover(t.Context(), target)
		if code := errorCode(err); code != "AccessDenied" {
			t.Errorf("assuming %s: got %v, want AccessDenied", otherRole, err)
		}
	})
	t.Run("may not write with its own credentials", func(t *testing.T) {
		_, err := awscloud.CreateSubnet(t.Context(), ec2.NewFromConfig(cfg), inventory.CreateSubnetRequest{
			NetworkID: n.vpc, CIDRBlock: "10.30.9.0/24", Zone: region + "a",
		})
		if code := errorCode(err); code != "UnauthorizedOperation" {
			t.Errorf("CreateSubnet as the operator's own role: got %v, want UnauthorizedOperation", err)
		}
	})

	t.Run("consumes its change events queue", func(t *testing.T) {
		adminSQS := sqs.NewFromConfig(admin)
		queueURL := createQueue(t, adminSQS, "aws-subnet-operator-events")
		var s sink
		es := s.eventSink()
		startEvents(t, &events.Poller{SQS: sqs.NewFromConfig(cfg), QueueURL: queueURL, Sink: es.Changed,
			OnCreate: es.Created, Received: es.Received, ReceiveFailed: es.ReceiveFailed,
			Debounce: 200 * time.Millisecond, Log: testr.New(t)})
		send(t, adminSQS, queueURL, changeEvent("CreateTags", ""))
		waitFor(t, "the event", 30*time.Second, func() bool {
			s.mu.Lock()
			defer s.mu.Unlock()
			return len(s.changed) > 0 || s.failures > 0
		})
		s.mu.Lock()
		failures := s.failures
		s.mu.Unlock()
		if failures > 0 {
			t.Fatalf("ReceiveMessage as %s failed", operatorRole)
		}
		// DeleteMessageBatch is authorized by sqs:DeleteMessage, the action the policy grants.
		waitFor(t, "the event to be deleted", 10*time.Second, func() bool { return queueDepth(t, adminSQS, queueURL) == 0 })
	})
	t.Run("may not read another queue", func(t *testing.T) {
		queueURL := createQueue(t, sqs.NewFromConfig(admin), "aso-other-"+ext[len(ext)-8:])
		_, err := sqs.NewFromConfig(cfg).ReceiveMessage(t.Context(), &sqs.ReceiveMessageInput{QueueUrl: aws.String(queueURL)})
		if code := errorCode(err); code != "AccessDenied" && code != "AccessDeniedException" {
			t.Errorf("ReceiveMessage on %s: got %v, want access denied", queueURL, err)
		}
	})
}

func errorCode(err error) string {
	if apiErr, ok := errors.AsType[smithy.APIError](err); ok {
		return apiErr.ErrorCode()
	}
	return ""
}
