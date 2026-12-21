package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"strings"
	"testing"
	"time"
)

const token = "QS1:chrome:150.0.8100.42:1800000000:0123456789abcdef0123456789abcdef"

func TestInputs(t *testing.T) {
	for _, tc := range []struct {
		s     string
		at    int64
		valid bool
	}{
		{token, 1800000000, true}, {token, 1800086399, true}, {token, 1800086400, false},
		{token, 1799999999, false}, {strings.Replace(token, "chrome", "edge", 1), 1800000001, true},
		{strings.Replace(token, "chrome", "/tmp/other", 1), 1800000000, false},
		{strings.Replace(token, "42:", "04:", 1), 1800000000, false}, {token + ":extra", 1800000000, false},
		{token[:len(token)-1], 1800000000, false},
	} {
		_, e := parse(tc.s, tc.at)
		if (e == nil) != tc.valid {
			t.Fatalf("%s: %v", tc.s, e)
		}
	}
}
func TestComparisons(t *testing.T) {
	for _, tc := range []struct {
		v    []string
		want string
	}{
		{nil, "unknown"}, {[]string{"", "200.0.0.0"}, "unknown"}, {[]string{"1.0.2.1", "999.2.1.0"}, "below"},
		{[]string{"150.0.8100.42"}, "meets"}, {[]string{"150.0.8100.9"}, "below"},
		{[]string{"150.0.8100.420", "150.0.8100.45"}, "meets"}, {[]string{"150.0.8100.043"}, "unknown"},
		{[]string{"150.0.8100.50 beta"}, "unknown"},
	} {
		if got := assess(tc.v, "150.0.8100.42"); got != tc.want {
			t.Fatalf("%v: %s", tc.v, got)
		}
	}
}
func TestPermissionAndDisclosure(t *testing.T) {
	clock := func() time.Time { return time.Unix(1800000001, 0) }
	for _, tc := range []struct {
		input string
		calls int
		ok    bool
	}{
		{"bad\nyes\nyes\n", 0, false}, {token + "\nno\n", 0, false}, {token + "\nyes\nno\n", 1, false}, {token + "\nyes\nyes\n", 1, true},
	} {
		var buf bytes.Buffer
		calls := 0
		err := run(strings.NewReader(tc.input), &buf, func(app string) []string {
			if app != "chrome" {
				t.Fatal(app)
			}
			calls++
			return []string{"150.0.8100.94"}
		}, clock)
		out := buf.String()
		if (err == nil) != tc.ok || calls != tc.calls || strings.Contains(out, "150.0.8100.94") || strings.Contains(out, "QS1:") != tc.ok {
			t.Fatal(out)
		}
		if !tc.ok {
			continue
		}
		var signed string
		for _, line := range strings.Split(out, "\n") {
			if strings.HasPrefix(line, "QS1:") {
				signed = line
			}
		}
		p := strings.Split(signed, ":")
		if len(p) != 9 || p[6] != "meets" {
			t.Fatal(signed)
		}
		pub, _ := base64.RawURLEncoding.DecodeString(p[7])
		sig, _ := base64.RawURLEncoding.DecodeString(p[8])
		if !ed25519.Verify(pub, []byte(strings.Join(p[:8], ":")), sig) {
			t.Fatal("signature not valid")
		}
		sum := sha256.Sum256([]byte(signed))
		if !strings.Contains(out, fmt.Sprintf("%x", sum[:12])) {
			t.Fatal("code missing")
		}
	}
}
func TestDifferentKeysExpiry(t *testing.T) {
	q, _ := parse(token, 1800000000)
	a, _, _ := reply(q, "unknown", 1800000010)
	b, _, _ := reply(q, "unknown", 1800000010)
	if a == b {
		t.Fatal("reused key")
	}
	if _, _, e := reply(q, "unknown", 1800086400); e == nil {
		t.Fatal("expired")
	}
	if _, _, e := reply(q, "leak", 1800000000); e == nil {
		t.Fatal("arbitrary payload")
	}
}
