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

package controller

import (
	"maps"
	"testing"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	"hypersurgery.dev/subnet-operator/internal/inventory"
)

// The claim tag is always written on AWS, and on GCP only when the scope binds it.
func TestBindsClaimTag(t *testing.T) {
	for _, tc := range []struct {
		name   string
		target inventory.Target
		want   bool
	}{
		{"AWS", inventory.Target{Provider: networkv1.ProviderAWS}, true},
		{"GCP without settings", inventory.Target{Provider: networkv1.ProviderGCP}, false},
		{"GCP unset", inventory.Target{Provider: networkv1.ProviderGCP, GCP: &networkv1.GCPScope{}}, false},
		{"GCP Skip", inventory.Target{Provider: networkv1.ProviderGCP,
			GCP: &networkv1.GCPScope{ClaimTag: networkv1.GCPClaimTagSkip}}, false},
		{"GCP Bind", inventory.Target{Provider: networkv1.ProviderGCP,
			GCP: &networkv1.GCPScope{ClaimTag: networkv1.GCPClaimTagBind}}, true},
	} {
		if got := bindsClaimTag(tc.target); got != tc.want {
			t.Errorf("%s: bindsClaimTag = %v, want %v", tc.name, got, tc.want)
		}
	}
}

// Without the claim tag, a claim cannot put one on its subnetwork through spec.tags either:
// the key is the operator's.
func TestSubnetTagsWithoutTheClaimTag(t *testing.T) {
	claim := &networkv1.SubnetClaim{
		ObjectMeta: metav1.ObjectMeta{Name: "checkout", Namespace: "payments"},
		Spec: networkv1.SubnetClaimSpec{Owner: "team-payments", Env: "prod",
			Tags: map[string]string{"hs-claim": "other_claim", "cost-center": "42"}},
	}
	got := subnetTags(claim, networkv1.ProviderGCP, false, "")
	want := map[string]string{"hs-owner": "team-payments", "hs-env": "prod", "hs-managed-by": "subnet-operator",
		"cost-center": "42"}
	if !maps.Equal(got, want) {
		t.Errorf("tags = %v, want %v", got, want)
	}
	got = subnetTags(claim, networkv1.ProviderGCP, true, "")
	if got["hs-claim"] != "payments_checkout" {
		t.Errorf("with the claim tag: hs-claim = %q, want payments_checkout", got["hs-claim"])
	}
}

// The team label becomes the hs/team tag on AWS, over a team tag in spec.tags, so that
// Karpenter and other tag selectors find a team's subnets. GCP and Azure do not get it.
func TestSubnetTagsTeamLabel(t *testing.T) {
	claim := &networkv1.SubnetClaim{
		ObjectMeta: metav1.ObjectMeta{Name: "payments-a", Namespace: "platform",
			Labels: map[string]string{networkv1.LabelTeam: "payments"}},
		Spec: networkv1.SubnetClaimSpec{Owner: "team-payments", Region: "eu-central-1",
			Tags: map[string]string{"hs/team": "someone-else", "cost-center": "42"}},
	}
	got := subnetTags(claim, networkv1.ProviderAWS, true, "eu-central-1a")
	want := map[string]string{"Name": "payments-a-a", "hs/owner": "team-payments", "hs/team": "payments",
		"hs/managed-by": "subnet-operator", "hs/claim": "platform/payments-a", "cost-center": "42"}
	if !maps.Equal(got, want) {
		t.Errorf("AWS tags = %v, want %v", got, want)
	}

	// Without the label, a team tag in spec.tags is the claim's own and passes through.
	delete(claim.Labels, networkv1.LabelTeam)
	if got := subnetTags(claim, networkv1.ProviderAWS, true, "eu-central-1a"); got["hs/team"] != "someone-else" {
		t.Errorf("without the label: hs/team = %q, want the spec.tags value", got["hs/team"])
	}

	claim.Labels[networkv1.LabelTeam] = "payments"
	claim.Spec.Tags = nil
	for _, p := range []networkv1.Provider{networkv1.ProviderGCP, networkv1.ProviderAzure} {
		for key := range subnetTags(claim, p, true, "") {
			if key == "hs-team" || key == "hs/team" {
				t.Errorf("%s: the team label was written as %s", p, key)
			}
		}
	}
}
