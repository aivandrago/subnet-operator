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
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/ec2"
	apierrors "k8s.io/apimachinery/pkg/api/errors"
	"k8s.io/apimachinery/pkg/api/meta"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/runtime"
	"k8s.io/apimachinery/pkg/types"
	clientgoscheme "k8s.io/client-go/kubernetes/scheme"
	"sigs.k8s.io/controller-runtime/pkg/client"
	"sigs.k8s.io/controller-runtime/pkg/envtest"
	"sigs.k8s.io/controller-runtime/pkg/reconcile"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	"hypersurgery.dev/subnet-operator/internal/controller"
	"hypersurgery.dev/subnet-operator/internal/inventory"
	"hypersurgery.dev/subnet-operator/internal/provider"
)

// startAPIServer starts envtest's kube-apiserver with the operator's CRDs. KUBEBUILDER_ASSETS
// comes from `make test-emulator`, as it does for `make test`.
func startAPIServer(t *testing.T) client.Client {
	t.Helper()
	if os.Getenv("KUBEBUILDER_ASSETS") == "" {
		t.Fatal("KUBEBUILDER_ASSETS is not set: run this suite with `make test-emulator`")
	}
	env := &envtest.Environment{
		CRDDirectoryPaths:     []string{filepath.Join("..", "..", "config", "crd", "bases")},
		ErrorIfCRDPathMissing: true,
	}
	cfg, err := env.Start()
	if err != nil {
		t.Fatalf("start envtest: %v", err)
	}
	t.Cleanup(func() { _ = env.Stop() })
	scheme := runtime.NewScheme()
	if err := clientgoscheme.AddToScheme(scheme); err != nil {
		t.Fatal(err)
	}
	if err := networkv1.AddToScheme(scheme); err != nil {
		t.Fatal(err)
	}
	c, err := client.New(cfg, client.Options{Scheme: scheme})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// operatorRig is the operator's two reconcilers, wired as cmd/main.go wires them, on a real
// kube-apiserver and the emulator, for one NetworkScope over one test network.
type operatorRig struct {
	t        *testing.T
	k8s      client.Client
	n        *network
	scopes   *controller.NetworkScopeReconciler
	claims   *controller.SubnetClaimReconciler
	notified []inventory.TargetKey
}

func newOperatorRig(t *testing.T, n *network) *operatorRig {
	t.Helper()
	k8s := startAPIServer(t)
	p, err := awscloud.NewFromEnvironment(t.Context(), awscloud.Options{})
	if err != nil {
		t.Fatal(err)
	}
	providers := provider.MustRegistry(p)
	r := &operatorRig{t: t, k8s: k8s, n: n}
	r.scopes = &controller.NetworkScopeReconciler{Client: k8s, Scheme: k8s.Scheme(), Providers: providers}
	r.claims = &controller.SubnetClaimReconciler{Client: k8s, Scheme: k8s.Scheme(), Providers: providers,
		WritesEnabled: true,
		// A created subnet resyncs its scope's target.
		Notify: func(ctx context.Context, keys []inventory.TargetKey) error {
			r.notified = append(r.notified, keys...)
			return r.scopes.NotifyChanged(ctx, keys)
		}}
	if err := k8s.Create(t.Context(), &networkv1.NetworkScope{
		ObjectMeta: metav1.ObjectMeta{Name: n.tag},
		Spec: networkv1.NetworkScopeSpec{
			Provider:          networkv1.ProviderAWS,
			NamespaceSelector: &metav1.LabelSelector{},
			Accounts:          []networkv1.Account{{ID: account}},
			Regions:           []string{region},
			NetworkSelector:   &networkv1.NetworkSelector{MatchTags: n.selector},
		},
	}); err != nil {
		t.Fatal(err)
	}
	return r
}

func (r *operatorRig) syncScope() {
	r.t.Helper()
	req := reconcile.Request{NamespacedName: types.NamespacedName{Name: r.n.tag}}
	if _, err := r.scopes.Reconcile(r.t.Context(), req); err != nil {
		r.t.Fatalf("reconcile the scope: %v", err)
	}
}

func (r *operatorRig) subnet(id string) (*networkv1.Subnet, bool) {
	r.t.Helper()
	s := &networkv1.Subnet{}
	err := r.k8s.Get(r.t.Context(), types.NamespacedName{Name: networkv1.ObjectName(id)}, s)
	if apierrors.IsNotFound(err) {
		return nil, false
	}
	if err != nil {
		r.t.Fatal(err)
	}
	return s, true
}

// checkMirror checks the scope's first sync: one VPC and its one public subnet.
func (r *operatorRig) checkMirror(existing string) {
	t := r.t
	t.Helper()
	scope := &networkv1.NetworkScope{}
	if err := r.k8s.Get(t.Context(), types.NamespacedName{Name: r.n.tag}, scope); err != nil {
		t.Fatal(err)
	}
	if !meta.IsStatusConditionTrue(scope.Status.Conditions, controller.ConditionReady) {
		t.Fatalf("the scope is not ready: %+v", scope.Status.Conditions)
	}
	if scope.Status.Networks != 1 || scope.Status.Subnets != 1 {
		t.Errorf("scope counts: %d networks, %d subnets; want 1 and 1", scope.Status.Networks, scope.Status.Subnets)
	}
	vpc := &networkv1.Network{}
	if err := r.k8s.Get(t.Context(), types.NamespacedName{Name: networkv1.ObjectName(r.n.vpc)}, vpc); err != nil {
		t.Fatalf("the VPC is not mirrored: %v", err)
	}
	if !slices.Equal(vpc.Status.CIDRBlocks, []string{"10.40.0.0/16"}) {
		t.Errorf("VPC CIDRs: %v", vpc.Status.CIDRBlocks)
	}
	s, ok := r.subnet(existing)
	if !ok {
		t.Fatalf("subnet %s is not mirrored", existing)
	}
	st := s.Status
	if st.CIDRBlock != "10.40.0.0/24" || st.Owner != "team-net" || st.TotalIPs == nil || *st.TotalIPs != 251 {
		t.Errorf("mirrored subnet status: %+v", st)
	}
	if st.AWS == nil || !st.AWS.Public || st.AWS.RouteTableID != r.n.rtb {
		t.Errorf("the subnet routed to the internet gateway is public on route table %s; got %+v", r.n.rtb, st.AWS)
	}
}

// claim creates a SubnetClaim in Create mode for two zones, reconciles it, checks its status
// and returns the IDs of the subnets it reports.
func (r *operatorRig) claim(name string) []string {
	t := r.t
	t.Helper()
	key := types.NamespacedName{Name: name, Namespace: "default"}
	if err := r.k8s.Create(t.Context(), &networkv1.SubnetClaim{
		ObjectMeta: metav1.ObjectMeta{Name: key.Name, Namespace: key.Namespace},
		Spec: networkv1.SubnetClaimSpec{
			ScopeRef: r.n.tag, Account: account, Region: region, NetworkID: r.n.vpc,
			PrefixLength: 24, Zones: []string{region + "a", region + "b"},
			Mode: networkv1.ClaimModeCreate, Owner: "team-payments", Env: "prod", Tier: "public",
			AWS: &networkv1.AWSClaimOptions{MapPublicIPOnLaunch: true, RouteTableID: r.n.rtb},
		},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := r.claims.Reconcile(t.Context(), reconcile.Request{NamespacedName: key}); err != nil {
		t.Fatalf("reconcile the claim: %v", err)
	}
	c := &networkv1.SubnetClaim{}
	if err := r.k8s.Get(t.Context(), key, c); err != nil {
		t.Fatal(err)
	}
	ready := meta.FindStatusCondition(c.Status.Conditions, controller.ConditionReady)
	if ready == nil || ready.Status != metav1.ConditionTrue || len(c.Status.Allocations) != 2 {
		t.Fatalf("the claim is not ready with two allocations: %+v", c.Status)
	}
	created := make([]string, 0, len(c.Status.Allocations))
	for _, a := range c.Status.Allocations {
		if a.State != networkv1.AllocationCreated || a.SubnetID == "" {
			t.Errorf("allocation not created: %+v", a)
		}
		if a.CIDRBlock == "10.40.0.0/24" {
			t.Errorf("allocation %s took the existing subnet's block", a.Name)
		}
		created = append(created, a.SubnetID)
	}
	if !slices.Contains(r.notified, inventory.TargetKey{Account: account, Region: region}) {
		t.Errorf("the claim did not ask for a resync of its target: %v", r.notified)
	}
	return created
}

// checkCreated checks the claimed subnets as EC2 has them: tagged and with public IPs.
func checkCreated(t *testing.T, api *ec2.Client, claim string, ids []string) {
	t.Helper()
	out, err := api.DescribeSubnets(t.Context(), &ec2.DescribeSubnetsInput{SubnetIds: ids})
	if err != nil {
		t.Fatalf("the claimed subnets are not in EC2: %v", err)
	}
	for _, sub := range out.Subnets {
		tags := map[string]string{}
		for _, tg := range sub.Tags {
			tags[aws.ToString(tg.Key)] = aws.ToString(tg.Value)
		}
		if tags["hs/claim"] != "default/"+claim || tags["hs/owner"] != "team-payments" ||
			tags["hs/managed-by"] != networkv1.TagManagedByValue {
			t.Errorf("subnet %s tags: %v", aws.ToString(sub.SubnetId), tags)
		}
		if !aws.ToBool(sub.MapPublicIpOnLaunch) {
			t.Errorf("subnet %s: MapPublicIpOnLaunch not set", aws.ToString(sub.SubnetId))
		}
	}
}

// The operator's reconcilers against a real kube-apiserver and the emulator, with nothing
// faked in between: a NetworkScope mirrors the emulator's VPC and subnets, a SubnetClaim in
// Create mode makes the subnets in the emulator and reports them, the next sync mirrors them,
// and a subnet deleted in EC2 leaves the inventory on the sync its change triggers.
func TestReconcileAgainstTheEmulator(t *testing.T) {
	n := newNetwork(t, "10.40.0.0/16")
	api := ec2Client(t)
	existing := createSubnet(t, api, n.vpc, "10.40.0.0/24", region+"a", map[string]string{"hs/owner": "team-net"})
	if _, err := api.AssociateRouteTable(t.Context(), &ec2.AssociateRouteTableInput{
		RouteTableId: aws.String(n.rtb), SubnetId: aws.String(existing),
	}); err != nil {
		t.Fatalf("associate: %v", err)
	}
	r := newOperatorRig(t, n)

	r.syncScope()
	r.checkMirror(existing)

	claimName := "claim-" + n.tag[len(n.tag)-8:]
	created := r.claim(claimName)
	checkCreated(t, api, claimName, created)

	// The claim's notification makes the next sync mirror what it created.
	r.syncScope()
	for _, id := range created {
		s, ok := r.subnet(id)
		if !ok {
			t.Errorf("claimed subnet %s is not mirrored", id)
			continue
		}
		if s.Status.AWS == nil || !s.Status.AWS.Public || s.Status.AWS.RouteTableID != n.rtb {
			t.Errorf("claimed subnet %s: %+v", id, s.Status.AWS)
		}
	}

	// A subnet deleted in EC2 leaves the inventory on the sync its change event triggers (the
	// event's own path, SQS to NotifyChanged, is TestChangeEventsReachThePoller).
	if _, err := api.DeleteSubnet(t.Context(), &ec2.DeleteSubnetInput{SubnetId: aws.String(created[0])}); err != nil {
		t.Fatalf("delete subnet: %v", err)
	}
	if err := r.scopes.NotifyChanged(t.Context(), []inventory.TargetKey{{Account: account, Region: region}}); err != nil {
		t.Fatal(err)
	}
	r.syncScope()
	if _, ok := r.subnet(created[0]); ok {
		t.Errorf("subnet %s was deleted in EC2 and is still mirrored", created[0])
	}
	if _, ok := r.subnet(created[1]); !ok {
		t.Errorf("subnet %s is still in EC2 and is no longer mirrored", created[1])
	}
}
