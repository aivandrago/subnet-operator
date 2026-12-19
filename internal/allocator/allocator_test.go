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

package allocator

import (
	"errors"
	"slices"
	"strings"
	"testing"
)

func TestAllocateFirstFit(t *testing.T) {
	pool := Pool{
		CIDRs: []string{"10.0.0.0/16"},
		Used:  []string{"10.0.0.0/24", "10.0.1.0/24", "10.0.3.0/25"},
	}
	got, err := Allocate(pool, 24, 3)
	if err != nil {
		t.Fatal(err)
	}
	// 10.0.2.0/24 is free; 10.0.3.0/24 overlaps the /25 in use; then 10.0.4.0 and 10.0.5.0.
	want := []string{"10.0.2.0/24", "10.0.4.0/24", "10.0.5.0/24"}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestAllocateSpansSecondaryBlocks(t *testing.T) {
	pool := Pool{
		CIDRs: []string{"100.64.0.0/22", "10.0.0.0/23"},
		Used:  []string{"10.0.0.0/23"}, // the primary block is full
	}
	got, err := Allocate(pool, 24, 2)
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"100.64.0.0/24", "100.64.1.0/24"}; !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestAllocateNoSpace(t *testing.T) {
	pool := Pool{CIDRs: []string{"10.0.0.0/24"}, Used: []string{"10.0.0.0/25"}}
	_, err := Allocate(pool, 25, 2)
	if !errors.Is(err, ErrNoSpace) {
		t.Fatalf("want ErrNoSpace, got %v", err)
	}
}

func TestAllocateSkipsBlocksLargerThanTheVPC(t *testing.T) {
	pool := Pool{CIDRs: []string{"10.0.0.0/26"}}
	if _, err := Allocate(pool, 24, 1); !errors.Is(err, ErrNoSpace) {
		t.Fatalf("a /24 cannot come out of a /26, got %v", err)
	}
}

func TestAllocateIgnoresIPv6AndRejectsGarbage(t *testing.T) {
	got, err := Allocate(Pool{CIDRs: []string{"2001:db8::/56", "10.9.0.0/24"}}, 26, 1)
	if err != nil || !slices.Equal(got, []string{"10.9.0.0/26"}) {
		t.Fatalf("got %v, %v", got, err)
	}
	if _, err := Allocate(Pool{CIDRs: []string{"nope"}}, 24, 1); err == nil {
		t.Fatal("garbage must be rejected")
	}
}

func TestAllocateIsDeterministic(t *testing.T) {
	pool := Pool{CIDRs: []string{"10.0.0.0/16"}, Used: []string{"10.0.128.0/17"}}
	a, _ := Allocate(pool, 20, 4)
	b, _ := Allocate(pool, 20, 4)
	if !slices.Equal(a, b) || a[0] != "10.0.0.0/20" || a[3] != "10.0.48.0/20" {
		t.Fatalf("unexpected %v / %v", a, b)
	}
}

// A forbidden range is never handed out, even when it is the only free space; the error then
// names it, so that a VPC whose block lies in 100.64.0.0/10 is not a mystery.
func TestAllocateSkipsForbiddenRanges(t *testing.T) {
	pool := Pool{
		CIDRs:     []string{"100.64.0.0/22", "10.0.0.0/23"},
		Used:      []string{"10.0.0.0/24"},
		Forbidden: []string{SharedAddressSpace},
	}
	got, err := Allocate(pool, 24, 1)
	if err != nil || !slices.Equal(got, []string{"10.0.1.0/24"}) {
		t.Fatalf("got %v, %v; want 10.0.1.0/24 and nothing from 100.64.0.0/10", got, err)
	}
	_, err = Allocate(pool, 24, 2)
	if !errors.Is(err, ErrNoSpace) || !strings.Contains(err.Error(), "100.64.0.0/10") {
		t.Fatalf("want ErrNoSpace naming 100.64.0.0/10, got %v", err)
	}
	// A forbidden range that only partly overlaps a block still frees the rest of it.
	got, err = Allocate(Pool{CIDRs: []string{"10.0.0.0/23"}, Forbidden: []string{"10.0.0.0/24"}}, 24, 1)
	if err != nil || !slices.Equal(got, []string{"10.0.1.0/24"}) {
		t.Fatalf("got %v, %v", got, err)
	}
	// Without forbidden ranges (--forbidden-cidrs=""), 100.64.0.0/10 is space like any other.
	pool.Forbidden = nil
	if got, err := Allocate(pool, 24, 2); err != nil || got[0] != "10.0.1.0/24" || got[1] != "100.64.0.0/24" {
		t.Fatalf("got %v, %v", got, err)
	}
}

func TestParseForbidden(t *testing.T) {
	got, err := ParseForbidden([]string{" 100.64.0.0/10", "", "192.0.2.0/24"})
	if err != nil || !slices.Equal(got, []string{"100.64.0.0/10", "192.0.2.0/24"}) {
		t.Fatalf("got %v, %v", got, err)
	}
	for _, bad := range []string{"nope", "2001:db8::/32", "10.1.2.3/8"} {
		if _, err := ParseForbidden([]string{bad}); err == nil {
			t.Errorf("%q must be refused", bad)
		}
	}
	if _, err := ParseForbidden([]string{"10.1.2.3/8"}); err == nil || !strings.Contains(err.Error(), "10.0.0.0/8") {
		t.Errorf("a host address must name the network address, got %v", err)
	}
}
