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
	"errors"
	"testing"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/ec2"
	ec2types "github.com/aws/aws-sdk-go-v2/service/ec2/types"

	networkv1 "hypersurgery.dev/subnet-operator/api/v1"
	awscloud "hypersurgery.dev/subnet-operator/internal/cloud/aws"
	"hypersurgery.dev/subnet-operator/internal/inventory"
)

// network is a managed VPC with an internet gateway and a route table of its own, the shape
// a public subnet needs: what the operator reads to tell public subnets from private ones.
type network struct {
	tag                string
	vpc, igw, rtb      string
	routeCreated       bool
	selector           map[string]string
	discoverer         *awscloud.Discoverer
	provider           *awscloud.Provider
	ownTarget          inventory.Target
	createRouteRefusal error
}

// newNetwork builds the VPC, attaches an internet gateway and creates a route table with a
// default route to it. A CreateRoute the emulator refuses is kept, not failed on: the tests
// that need the route skip on it, the others go on.
func newNetwork(t *testing.T, cidr string) *network {
	t.Helper()
	api := ec2Client(t)
	n := &network{tag: unique(t)}
	n.selector = map[string]string{"hs/emulator-test": n.tag}
	n.vpc = createVPC(t, api, cidr, map[string]string{"hs/emulator-test": n.tag, "Name": n.tag})

	igw, err := api.CreateInternetGateway(t.Context(), &ec2.CreateInternetGatewayInput{})
	if err != nil {
		t.Fatalf("create internet gateway: %v", err)
	}
	n.igw = aws.ToString(igw.InternetGateway.InternetGatewayId)
	if _, err := api.AttachInternetGateway(t.Context(), &ec2.AttachInternetGatewayInput{
		InternetGatewayId: aws.String(n.igw), VpcId: aws.String(n.vpc),
	}); err != nil {
		t.Fatalf("attach internet gateway: %v", err)
	}
	rt, err := api.CreateRouteTable(t.Context(), &ec2.CreateRouteTableInput{VpcId: aws.String(n.vpc)})
	if err != nil {
		t.Fatalf("create route table: %v", err)
	}
	n.rtb = aws.ToString(rt.RouteTable.RouteTableId)
	_, err = api.CreateRoute(t.Context(), &ec2.CreateRouteInput{
		RouteTableId: aws.String(n.rtb), DestinationCidrBlock: aws.String("0.0.0.0/0"), GatewayId: aws.String(n.igw),
	})
	n.routeCreated, n.createRouteRefusal = err == nil, err

	n.provider, err = awscloud.NewFromEnvironment(context.Background(), awscloud.Options{})
	if err != nil {
		t.Fatalf("build the provider: %v", err)
	}
	n.discoverer, err = awscloud.NewDiscoverer(context.Background())
	if err != nil {
		t.Fatalf("build the discoverer: %v", err)
	}
	n.ownTarget = inventory.Target{Provider: networkv1.ProviderAWS, Scope: n.tag, Account: account, Region: region,
		NetworkSelector: n.selector}
	return n
}

// requireRoute skips a test that needs the default route, when the emulator refused it.
func (n *network) requireRoute(t *testing.T) {
	t.Helper()
	if !n.routeCreated {
		skipGap(t, gapCreateRoute, "CreateRoute 0.0.0.0/0 -> "+n.igw+" was refused: "+n.createRouteRefusal.Error())
	}
}

func (n *network) discover(t *testing.T) *inventory.Snapshot {
	t.Helper()
	snap, err := n.provider.Discover(t.Context(), n.ownTarget)
	if err != nil {
		t.Fatalf("discover: %v", err)
	}
	return snap
}

func findSubnet(snap *inventory.Snapshot, id string) (inventory.Subnet, bool) {
	for _, s := range snap.Subnets {
		if s.ID == id {
			return s, true
		}
	}
	return inventory.Subnet{}, false
}

// routeTableOf reads what DescribeRouteTables says about a subnet's explicit association and
// whether the table has the default route: what the emulator itself reports, before the
// operator's reading of it is checked.
func routeTableOf(t *testing.T, rtb, subnet string) (associated, defaultRoute bool) {
	t.Helper()
	out, err := ec2Client(t).DescribeRouteTables(t.Context(), &ec2.DescribeRouteTablesInput{RouteTableIds: []string{rtb}})
	if err != nil {
		t.Fatalf("describe route table %s: %v", rtb, err)
	}
	for _, rt := range out.RouteTables {
		for _, a := range rt.Associations {
			if aws.ToString(a.SubnetId) == subnet {
				associated = true
			}
		}
		for _, r := range rt.Routes {
			if aws.ToString(r.DestinationCidrBlock) == "0.0.0.0/0" && aws.ToString(r.GatewayId) != "" {
				defaultRoute = true
			}
		}
	}
	return associated, defaultRoute
}

// A subnet associated with a route table whose default route goes to an internet gateway is
// public; one on the VPC's main route table, which has no such route, is private.
func TestDiscoveryTellsPublicFromPrivate(t *testing.T) {
	n := newNetwork(t, "10.20.0.0/16")
	api := ec2Client(t)
	public := createSubnet(t, api, n.vpc, "10.20.1.0/24", region+"a", map[string]string{"hs/tier": "public"})
	private := createSubnet(t, api, n.vpc, "10.20.2.0/24", region+"b", nil)
	if _, err := api.AssociateRouteTable(t.Context(), &ec2.AssociateRouteTableInput{
		RouteTableId: aws.String(n.rtb), SubnetId: aws.String(public),
	}); err != nil {
		t.Fatalf("associate the public subnet: %v", err)
	}

	snap := n.discover(t)
	if len(snap.Networks) != 1 || snap.Networks[0].ID != n.vpc {
		t.Fatalf("the selector should match only %s, got %+v", n.vpc, snap.Networks)
	}
	p, ok := findSubnet(snap, public)
	if !ok {
		t.Fatalf("subnet %s was not discovered", public)
	}
	q, ok := findSubnet(snap, private)
	if !ok {
		t.Fatalf("subnet %s was not discovered", private)
	}
	if q.AWS == nil || q.AWS.Public {
		t.Errorf("the subnet on the main route table must be private, got %+v", q.AWS)
	}
	if q.AWS != nil && q.AWS.RouteTableID == "" {
		t.Errorf("the private subnet should report the VPC's main route table")
	}

	n.requireRoute(t)
	if associated, route := routeTableOf(t, n.rtb, public); !associated || !route {
		skipGap(t, gapRouteTableReads, "DescribeRouteTables does not show the association or the default route "+
			"that AssociateRouteTable and CreateRoute just made")
	}
	if p.AWS == nil || p.AWS.RouteTableID != n.rtb {
		t.Errorf("the public subnet should report route table %s, got %+v", n.rtb, p.AWS)
	}
	if p.AWS == nil || !p.AWS.Public {
		t.Errorf("the subnet routed to %s must be public, got %+v", n.igw, p.AWS)
	}
}

// The operator's CreateSubnet with the AWS claim options: the subnet is tagged, gets
// MapPublicIpOnLaunch, and is associated with the requested route table; discovery then
// reports it as the operator expects.
func TestCreateSubnetWithClaimOptions(t *testing.T) {
	n := newNetwork(t, "10.21.0.0/16")
	id, err := n.provider.CreateSubnet(t.Context(), n.ownTarget, inventory.CreateSubnetRequest{
		NetworkID: n.vpc, CIDRBlock: "10.21.4.0/24", Zone: region + "a",
		Tags: map[string]string{"Name": n.tag + "-a", "hs/owner": "team-emulator", "hs/claim": "default/" + n.tag},
		AWS:  &networkv1.AWSClaimOptions{MapPublicIPOnLaunch: true, RouteTableID: n.rtb},
	})
	if err != nil {
		t.Fatalf("create subnet: %v", err)
	}

	out, err := ec2Client(t).DescribeSubnets(t.Context(), &ec2.DescribeSubnetsInput{SubnetIds: []string{id}})
	if err != nil || len(out.Subnets) != 1 {
		t.Fatalf("describe the new subnet %s: %v %+v", id, err, out)
	}
	s := out.Subnets[0]
	if got := aws.ToString(s.CidrBlock); got != "10.21.4.0/24" {
		t.Errorf("CIDR: got %s", got)
	}
	if got := aws.ToString(s.AvailabilityZone); got != region+"a" {
		t.Errorf("zone: got %s", got)
	}
	if !aws.ToBool(s.MapPublicIpOnLaunch) {
		t.Errorf("MapPublicIpOnLaunch was not set")
	}
	tags := map[string]string{}
	for _, tg := range s.Tags {
		tags[aws.ToString(tg.Key)] = aws.ToString(tg.Value)
	}
	for k, v := range map[string]string{"hs/owner": "team-emulator", "hs/claim": "default/" + n.tag} {
		if tags[k] != v {
			t.Errorf("tag %s: got %q, want %q", k, tags[k], v)
		}
	}

	snap := n.discover(t)
	got, ok := findSubnet(snap, id)
	if !ok {
		t.Fatalf("the created subnet %s was not discovered", id)
	}
	if got.CIDRBlock != "10.21.4.0/24" || got.Tags["hs/claim"] != "default/"+n.tag {
		t.Errorf("discovered subnet: %+v", got)
	}

	if associated, _ := routeTableOf(t, n.rtb, id); !associated {
		skipGap(t, gapRouteTableReads, "DescribeRouteTables does not show the association AssociateRouteTable made")
	}
	if got.AWS == nil || got.AWS.RouteTableID != n.rtb {
		t.Errorf("the subnet should report the route table it was associated with, %s; got %+v", n.rtb, got.AWS)
	}
	n.requireRoute(t)
	if got.AWS == nil || !got.AWS.Public {
		t.Errorf("the subnet on a route table with an internet gateway default route must be public, got %+v", got.AWS)
	}
}

// A CIDR outside the VPC and one already taken are both inventory.ErrCIDRConflict, which is
// what makes the claim controller reallocate instead of retrying the same block forever.
func TestCreateSubnetConflicts(t *testing.T) {
	n := newNetwork(t, "10.22.0.0/16")
	createSubnet(t, ec2Client(t), n.vpc, "10.22.1.0/24", region+"a", nil)
	for name, cidr := range map[string]string{"taken": "10.22.1.0/24", "outside the VPC": "10.99.0.0/24"} {
		t.Run(name, func(t *testing.T) {
			_, err := n.provider.CreateSubnet(t.Context(), n.ownTarget, inventory.CreateSubnetRequest{
				NetworkID: n.vpc, CIDRBlock: cidr, Zone: region + "a",
			})
			if !errors.Is(err, inventory.ErrCIDRConflict) {
				t.Errorf("CreateSubnet %s: got %v, want ErrCIDRConflict", cidr, err)
			}
		})
	}
}

// A subnet deleted in AWS is gone from the next discovery, which is how its Subnet object is
// removed on the next resync.
func TestDeletedSubnetLeavesDiscovery(t *testing.T) {
	n := newNetwork(t, "10.23.0.0/16")
	api := ec2Client(t)
	id := createSubnet(t, api, n.vpc, "10.23.1.0/24", region+"a", nil)
	if _, ok := findSubnet(n.discover(t), id); !ok {
		t.Fatalf("subnet %s was not discovered", id)
	}
	if _, err := api.DeleteSubnet(t.Context(), &ec2.DeleteSubnetInput{SubnetId: aws.String(id)}); err != nil {
		t.Fatalf("delete subnet: %v", err)
	}
	if s, ok := findSubnet(n.discover(t), id); ok {
		t.Errorf("deleted subnet %s is still discovered: %+v", id, s)
	}
}

// ApplyTags, the one call an import needs, adds the ownership tags and leaves the others.
func TestImportTagsAdd(t *testing.T) {
	n := newNetwork(t, "10.24.0.0/16")
	api := ec2Client(t)
	id := createSubnet(t, api, n.vpc, "10.24.1.0/24", region+"a", map[string]string{"Name": "by-hand", "cost": "cc-1"})
	if err := n.provider.WriteOwnership(t.Context(), n.ownTarget, id, map[string]string{
		"hs/owner": "team-import", "hs/managed-by": networkv1.TagManagedByValue,
	}); err != nil {
		t.Fatalf("write ownership: %v", err)
	}
	out, err := api.DescribeTags(t.Context(), &ec2.DescribeTagsInput{
		Filters: []ec2types.Filter{{Name: aws.String("resource-id"), Values: []string{id}}},
	})
	if err != nil {
		t.Fatalf("describe tags: %v", err)
	}
	got := map[string]string{}
	for _, tg := range out.Tags {
		got[aws.ToString(tg.Key)] = aws.ToString(tg.Value)
	}
	want := map[string]string{"Name": "by-hand", "cost": "cc-1", "hs/owner": "team-import",
		"hs/managed-by": networkv1.TagManagedByValue}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("tag %s: got %q, want %q (all: %v)", k, got[k], v, got)
		}
	}
}

// An account entry with a role is reached with sts:AssumeRole and the role's external ID, the
// path every spoke account takes. The emulator has one account, so the role is in it: this
// checks the operator's credential chain through STS on the wire, and that the emulator's
// trust policy check sees the external ID, not account isolation.
func TestDiscoveryThroughAssumedRole(t *testing.T) {
	n := newNetwork(t, "10.25.0.0/16")
	id := createSubnet(t, ec2Client(t), n.vpc, "10.25.1.0/24", region+"a", nil)
	role := createRole(t, "aso-read-"+n.tag[len(n.tag)-8:], "ext-"+n.tag, shippedPolicy(t, "spoke-readonly-role.cfn.yaml"))

	t.Run("with the role's external ID", func(t *testing.T) {
		target := n.ownTarget
		target.Identity = awscloud.Identity{RoleARN: role, ExternalID: "ext-" + n.tag}
		snap, err := n.discoverer.Discover(t.Context(), target)
		if err != nil {
			t.Fatalf("discover through %s: %v", role, err)
		}
		if _, ok := findSubnet(snap, id); !ok {
			t.Errorf("subnet %s was not discovered through the assumed role", id)
		}
	})
	t.Run("with another external ID", func(t *testing.T) {
		// A fresh discoverer: credentials are cached per role and external ID, not shared.
		d, err := awscloud.NewDiscoverer(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		target := n.ownTarget
		target.Identity = awscloud.Identity{RoleARN: role, ExternalID: "wrong"}
		_, err = d.Discover(t.Context(), target)
		if code := errorCode(err); code != "AccessDenied" {
			t.Errorf("assuming %s with the wrong external ID: got %v, want AccessDenied", role, err)
		}
		if errors.Is(err, inventory.ErrThrottled) {
			t.Errorf("a refused AssumeRole must not read as throttling: %v", err)
		}
	})
}
