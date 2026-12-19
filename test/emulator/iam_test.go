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
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	v4 "github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"go.yaml.in/yaml/v3"
)

// iamCall makes one IAM Query API call. The operator itself never calls IAM, so the suite does
// not pull in the IAM client for the few calls its fixtures need: a signed form post will do.
func iamCall(t *testing.T, action string, params url.Values) {
	t.Helper()
	if status, body := iamRequest(t, action, params); status != http.StatusOK {
		t.Fatalf("IAM %s: HTTP %d: %s", action, status, body)
	}
}

// iamRequest makes the call and returns the status and body, for a caller that handles errors.
func iamRequest(t *testing.T, action string, params url.Values) (int, string) {
	t.Helper()
	params.Set("Action", action)
	params.Set("Version", "2010-05-08")
	form := params.Encode()

	cfg := awsConfig(t.Context())
	creds, err := cfg.Credentials.Retrieve(t.Context())
	if err != nil {
		t.Fatalf("emulator credentials: %v", err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost,
		strings.TrimSuffix(os.Getenv("AWS_ENDPOINT_URL"), "/")+"/", strings.NewReader(form))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded; charset=utf-8")
	sum := sha256.Sum256([]byte(form))
	if err := v4.NewSigner().SignHTTP(t.Context(), creds, req, hex.EncodeToString(sum[:]), "iam", region,
		time.Now()); err != nil {
		t.Fatalf("sign %s: %v", action, err)
	}
	// The SDK's own HTTP client, which trusts AWS_CA_BUNDLE.
	resp, err := cfg.HTTPClient.Do(req)
	if err != nil {
		t.Fatalf("IAM %s: %v", action, err)
	}
	defer func() { _ = resp.Body.Close() }()
	body, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(body)
}

// trustPolicy lets the emulator's own user assume a role with the external ID, the condition
// the operator's account roles carry. An untrusted role asks for another external ID, which
// is how an identity is revoked: IAM refuses a principal that does not exist, so naming
// nobody is not an option.
func trustPolicy(externalID string, trusted bool) string {
	if !trusted {
		externalID = "revoked-" + externalID
	}
	return fmt.Sprintf(`{"Version":"2012-10-17","Statement":[{"Effect":"Allow",`+
		`"Principal":{"AWS":"arn:aws:iam::%s:root"},"Action":"sts:AssumeRole",`+
		`"Condition":{"StringEquals":{"sts:ExternalId":%q}}}]}`, account, externalID)
}

// createRole creates a role the emulator's user may assume with the external ID, with the
// inline policy, and returns its ARN. A role of that name left by an earlier run against the
// same emulator is taken over: its trust and policy are replaced.
func createRole(t *testing.T, name, externalID, policy string) string {
	t.Helper()
	status, body := iamRequest(t, "CreateRole", url.Values{"RoleName": {name},
		"AssumeRolePolicyDocument": {trustPolicy(externalID, true)}})
	switch {
	case status == http.StatusConflict || strings.Contains(body, "EntityAlreadyExists"):
		setTrust(t, name, externalID, true)
	case status != http.StatusOK:
		t.Fatalf("IAM CreateRole %s: HTTP %d: %s", name, status, body)
	}
	iamCall(t, "PutRolePolicy", url.Values{"RoleName": {name}, "PolicyName": {"operator"}, "PolicyDocument": {policy}})
	return "arn:aws:iam::" + account + ":role/" + name
}

// setTrust changes whether the emulator's user may assume the role.
func setTrust(t *testing.T, name, externalID string, trusted bool) {
	t.Helper()
	iamCall(t, "UpdateAssumeRolePolicy", url.Values{"RoleName": {name},
		"PolicyDocument": {trustPolicy(externalID, trusted)}})
}

// shippedPolicy reads the permission policy of a role the operator ships in deploy/iam, the
// one its users deploy, so the emulator's IAM evaluates exactly what the documentation tells
// them to grant. A CloudFormation template's !Sub is resolved for this account; a .json file
// is a policy document already.
func shippedPolicy(t *testing.T, file string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "deploy", "iam", file))
	if err != nil {
		t.Fatal(err)
	}
	if strings.HasSuffix(file, ".json") {
		return string(raw)
	}
	var doc yaml.Node
	if err := yaml.Unmarshal(raw, &doc); err != nil {
		t.Fatalf("parse %s: %v", file, err)
	}
	policies := lookup(lookup(firstValue(lookup(doc.Content[0], "Resources")), "Properties"), "Policies")
	if policies == nil || policies.Kind != yaml.SequenceNode || len(policies.Content) != 1 {
		t.Fatalf("%s: expected one role with one inline policy", file)
	}
	out, err := json.Marshal(cfnValue(lookup(policies.Content[0], "PolicyDocument")))
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

// lookup returns the value of a mapping's key, or nil.
func lookup(n *yaml.Node, key string) *yaml.Node {
	if n == nil {
		return nil
	}
	for i := 0; i+1 < len(n.Content); i += 2 {
		if n.Content[i].Value == key {
			return n.Content[i+1]
		}
	}
	return nil
}

// firstValue is the value of a mapping's first entry: the template's one resource.
func firstValue(n *yaml.Node) *yaml.Node {
	if n == nil || len(n.Content) < 2 {
		return nil
	}
	return n.Content[1]
}

// cfnValue turns a template node into plain data, resolving !Sub for the emulator's account.
func cfnValue(n *yaml.Node) any {
	switch n.Kind {
	case yaml.MappingNode:
		m := map[string]any{}
		for i := 0; i+1 < len(n.Content); i += 2 {
			m[n.Content[i].Value] = cfnValue(n.Content[i+1])
		}
		return m
	case yaml.SequenceNode:
		l := make([]any, 0, len(n.Content))
		for _, c := range n.Content {
			l = append(l, cfnValue(c))
		}
		return l
	default:
		if n.Tag == "!Sub" {
			return strings.NewReplacer("${AWS::Partition}", "aws", "${AWS::AccountId}", account).Replace(n.Value)
		}
		return n.Value
	}
}
