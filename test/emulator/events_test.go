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
	"fmt"
	"slices"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/sqs"
	sqstypes "github.com/aws/aws-sdk-go-v2/service/sqs/types"
	"github.com/go-logr/logr/testr"
	"sigs.k8s.io/controller-runtime/pkg/manager"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	"hypersurgery.dev/subnet-operator/internal/inventory"
	"hypersurgery.dev/subnet-operator/internal/provider"
)

// The emulator publishes no "AWS API Call via CloudTrail" event to EventBridge for any
// service, so the rule deploy/events installs never fires on a real EC2 call there.
const gapCloudTrailEvents = "20261119T154334Z-cloudtrail-dynamodb-events-sqs-no-aws-api-call.md"

// changeEvent is the EventBridge envelope of a CloudTrail-recorded EC2 call, as the rule of
// deploy/events delivers it to the queue.
func changeEvent(eventName, subnetID string) string {
	response := ""
	if subnetID != "" {
		response = fmt.Sprintf(`,"responseElements":{"subnet":{"subnetId":%q}}`, subnetID)
	}
	return fmt.Sprintf(`{"version":"0","source":"aws.ec2","detail-type":"AWS API Call via CloudTrail",`+
		`"account":%q,"region":%q,"detail":{"eventSource":"ec2.amazonaws.com","eventName":%q,`+
		`"awsRegion":%q,"recipientAccountId":%q,`+
		`"userIdentity":{"arn":"arn:aws:iam::%s:user/somebody"}%s}}`,
		account, region, eventName, region, account, account, response)
}

func createQueue(t *testing.T, client *sqs.Client, name string) string {
	t.Helper()
	out, err := client.CreateQueue(t.Context(), &sqs.CreateQueueInput{QueueName: aws.String(name)})
	if err != nil {
		t.Fatalf("create queue %s: %v", name, err)
	}
	return aws.ToString(out.QueueUrl)
}

func send(t *testing.T, client *sqs.Client, queueURL string, bodies ...string) {
	t.Helper()
	for _, b := range bodies {
		if _, err := client.SendMessage(t.Context(), &sqs.SendMessageInput{QueueUrl: aws.String(queueURL),
			MessageBody: aws.String(b)}); err != nil {
			t.Fatalf("send message: %v", err)
		}
	}
}

// queueDepth is the number of messages on the queue, visible or received and not deleted.
func queueDepth(t *testing.T, client *sqs.Client, queueURL string) int {
	t.Helper()
	out, err := client.GetQueueAttributes(t.Context(), &sqs.GetQueueAttributesInput{
		QueueUrl: aws.String(queueURL),
		AttributeNames: []sqstypes.QueueAttributeName{sqstypes.QueueAttributeNameApproximateNumberOfMessages,
			sqstypes.QueueAttributeNameApproximateNumberOfMessagesNotVisible},
	})
	if err != nil {
		t.Fatalf("queue attributes: %v", err)
	}
	n := 0
	for _, v := range out.Attributes {
		c, _ := strconv.Atoi(v)
		n += c
	}
	return n
}

// sink records what the poller hands the operator.
type sink struct {
	mu       sync.Mutex
	changed  []inventory.TargetKey
	created  []inventory.Creation
	results  []string
	failures int
}

func (s *sink) eventSink() provider.EventSink {
	return provider.EventSink{
		Changed: func(_ context.Context, keys []inventory.TargetKey) error {
			s.mu.Lock()
			defer s.mu.Unlock()
			s.changed = append(s.changed, keys...)
			return nil
		},
		Created: func(_ context.Context, c []inventory.Creation) {
			s.mu.Lock()
			defer s.mu.Unlock()
			s.created = append(s.created, c...)
		},
		Received: func(result string) {
			s.mu.Lock()
			defer s.mu.Unlock()
			s.results = append(s.results, result)
		},
		ReceiveFailed: func() {
			s.mu.Lock()
			defer s.mu.Unlock()
			s.failures++
		},
	}
}

// waitFor polls cond until it holds or the time is up.
func waitFor(t *testing.T, what string, timeout time.Duration, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out after %s waiting for %s", timeout, what)
		}
		time.Sleep(100 * time.Millisecond)
	}
}

// startEvents runs the provider's event runnable until the test ends.
func startEvents(t *testing.T, r manager.Runnable) {
	t.Helper()
	if r == nil {
		t.Fatal("the provider has no event runnable although a queue is configured")
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		_ = r.Start(ctx)
	}()
	t.Cleanup(func() {
		cancel()
		<-done
	})
}

// The change-event path end to end on the emulator's SQS: the provider the operator builds
// from --events-queue-url long-polls the queue, hands a relevant event to the inventory as a
// changed account/region and a creation, counts every message by what it was, and deletes
// all of them with DeleteMessageBatch, malformed ones included.
func TestChangeEventsReachThePoller(t *testing.T) {
	admin := sqs.NewFromConfig(awsConfig(t.Context()))
	queueURL := createQueue(t, admin, "aso-events-"+unique(t)[len(unique(t))-8:])

	p, err := awscloud.NewFromEnvironment(t.Context(), awscloud.Options{
		EventsQueueURL: queueURL, EventsDebounce: 200 * time.Millisecond, Log: testr.New(t),
	})
	if err != nil {
		t.Fatalf("build the provider with a queue: %v", err)
	}
	if !slices.Contains(p.Capabilities(), networkv1.CapabilityChangeEvents) {
		t.Errorf("a provider with a queue must report %s, got %v", networkv1.CapabilityChangeEvents, p.Capabilities())
	}
	var s sink
	startEvents(t, p.Events(s.eventSink()))

	send(t, admin, queueURL,
		changeEvent("CreateSubnet", "subnet-0emulator1"),
		changeEvent("DescribeVpcs", ""),
		`{"not an event"`,
	)

	want := inventory.TargetKey{Account: account, Region: region}
	waitFor(t, "the changed target", 30*time.Second, func() bool {
		s.mu.Lock()
		defer s.mu.Unlock()
		return slices.Contains(s.changed, want) && len(s.results) == 3
	})
	s.mu.Lock()
	results, created, failures := slices.Sorted(slices.Values(s.results)), s.created, s.failures
	s.mu.Unlock()
	wantResults := []string{provider.EventIgnored, provider.EventMalformed, provider.EventResync}
	if !slices.Equal(results, wantResults) {
		t.Errorf("message results: got %v, want %v", results, wantResults)
	}
	if len(created) != 1 || created[0].ResourceID != "subnet-0emulator1" || created[0].EventName != "CreateSubnet" ||
		created[0].Principal != "arn:aws:iam::"+account+":user/somebody" {
		t.Errorf("creations: got %+v", created)
	}
	if failures != 0 {
		t.Errorf("%d receive failures", failures)
	}
	waitFor(t, "the queue to be empty", 10*time.Second, func() bool { return queueDepth(t, admin, queueURL) == 0 })
}

// The CloudTrail half of the path: an EC2 call recorded by CloudTrail reaches the queue
// through the EventBridge rule of deploy/events. The emulator does not publish CloudTrail
// events to EventBridge, so the test above puts the envelope on the queue itself.
func TestEC2CallReachesTheQueueThroughEventBridge(t *testing.T) {
	skipGap(t, gapCloudTrailEvents,
		"no \"AWS API Call via CloudTrail\" event reaches an EventBridge rule, for any service")
}
