package main

import (
	"bytes"
	"crypto/ed25519"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"quietsignal/device/catalog"
	"strings"
	"testing"
	"time"
)

var when = time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)

func fake() Sample {
	return collect("darwin", func(name string) string {
		return map[string]string{
			"disk": "FileVault is On.", "firewall": "Firewall is disabled. (State = 0)"}[name]
	}, func(app string) []string { return []string{"123.4.5.6"} }, when)
}
func TestPlatforms(t *testing.T) {
	for _, tc := range []struct{ os, id, in, want string }{
		{"darwin", "disk", "FileVault is On.", good}, {"darwin", "disk", "FileVault is Off.", review}, {"darwin", "disk", "FileVault is On.\nEncryption in progress", unknown},
		{"darwin", "firewall", "Firewall is enabled. (State = 1)", good}, {"darwin", "firewall", "Firewall is disabled. (State = 0)", review}, {"darwin", "updates", "No new software available.", "none-listed"}, {"darwin", "updates", "Software Update Tool\n* Label: Example", review},
		{"windows", "disk", "enabled", good}, {"windows", "disk", "review", review}, {"windows", "disk", "", unknown}, {"windows", "firewall", "enabled\nreview", unknown}, {"windows", "updates", "none-listed", "none-listed"}, {"windows", "updates", "enabled", unknown}, {"windows", "firewall", "Access denied", unknown}, {"windows", "disk", "none-listed", unknown}, {"linux", "disk", "enabled", unknown},
	} {
		if got := parseState(tc.os, tc.id, tc.in); got != tc.want {
			t.Error(tc, got)
		}
	}
	sample := collect("windows", func(string) string { return "" }, func(string) []string { return []string{"1.2.3.4", "raw error"} }, when)
	if sample.Items[3].State != "partial" || len(sample.Items[3].Versions) != 1 {
		t.Fatal("failed to drop raw value")
	}
	v := testVault()
	v.state.Sample = sample
	v.state.Floors = map[string]string{"edge": "1.1.1.1"}
	if snapshot(v, when).Checks["edge"] != unknown {
		t.Fatal("partial became pass")
	}
}
func testVault() *Vault {
	return &Vault{id: "studio", state: Workspace{Sample: fake(), Feed: baseline, Seed: entropy(32)}}
}
func TestGraph(t *testing.T) {
	s := fake()
	d := catalog.Document{Rows: []catalog.Row{{"CVE-2026-1234", "Google", "Chromium", "2026-12-11"}, {"CVE-2026-1235", "Google", "Chrome for Android UI", "2026-12-12"}, {"CVE-2026-1236", "Apple", "iOS", "2026-12-13"}}}
	m := matches(s, d)
	if len(m) != 1 || len(m[0].Paths) != 2 || m[0].Paths[1][1] != "Chromium" {
		t.Fatal(m)
	}
	g, e := graph(s, d, "")
	if e != nil {
		t.Fatal(e)
	}
	if g.link("tenant", "CITES", "observed/disk") == nil || g.link("device", "USES", "fake") == nil || g.link("device", "ANY", "chrome") == nil || len(g.next("policy", "ALLOWS")) > 0 {
		t.Fatal("invalid link mapped")
	}
	s.Items = s.Items[:3]
	if len(matches(s, d)) != 0 {
		t.Fatal("phantom application")
	}
}
func TestChangeHistory(t *testing.T) {
	w := Workspace{Feed: baseline}
	s := fake()
	w.record(s)
	w.record(s)
	if len(w.History) != 1 {
		t.Fatal("duplicate alert")
	}
	n := fake()
	n.Items[3].Versions = []string{"124.5.6.7"}
	n.Items[1].State = good
	w.record(n)
	if len(w.History) != 3 {
		t.Fatal(w.History)
	}
	d := catalog.Document{Version: "2026.12.20", Released: "2026-12-20T10:00:00Z", Rows: append([]catalog.Row(nil), baseline.Rows...)}
	d.Rows = append(d.Rows, catalog.Row{"CVE-2026-9999999", "Google", "Chromium", "2026-12-20"})
	if w.update(d, when) != nil || w.update(d, when) != nil || len(w.History) != 4 || !strings.Contains(w.History[0].Text, "CVE-2026-9999999") {
		t.Fatal(w.History)
	}
	if w.update(baseline, when) == nil || w.update(d, when.Add(8*24*time.Hour)) == nil {
		t.Fatal("accepted stale release")
	}
	for i := 0; i < 80; i++ {
		w.event(0, "event")
	}
	if len(w.History) != 64 {
		t.Fatal("retention")
	}
}
func TestVaultIsolation(t *testing.T) {
	dir := t.TempDir()
	pass := "testing 14+ characters"
	if _, e := openVault(dir, "../outside", pass, true); e == nil {
		t.Fatal("path escape")
	}
	if _, e := openVault(dir, "alpha", "short", true); e == nil {
		t.Fatal("weak secret")
	}
	a, e := openVault(dir, "alpha", pass, true)
	if e != nil {
		t.Fatal(e)
	}
	a.state.record(fake())
	if e = a.save(false); e != nil {
		t.Fatal(e)
	}
	b, e := openVault(dir, "beta", pass, true)
	if e != nil || b.pin() == a.pin() {
		t.Fatal("key reuse")
	}
	if _, e := openVault(dir, "alpha", pass, true); e == nil {
		t.Fatal("overwrite")
	}
	raw, e := os.ReadFile(a.path)
	if e != nil || bytes.Contains(raw, []byte("123.4.5.6")) || bytes.Contains(raw, []byte("CVE-")) {
		t.Fatal("plaintext")
	}
	if _, e := openVault(dir, "alpha", pass+"!", false); e == nil {
		t.Fatal("wrong passphrase")
	}
	if e = os.WriteFile(b.path, raw, 0600); e != nil {
		t.Fatal(e)
	}
	if _, e := openVault(dir, "beta", pass, false); e == nil {
		t.Fatal("substitution")
	}
	copy, e := openVault(dir, "alpha", pass, false)
	if e != nil || copy.pin() != a.pin() {
		t.Fatal("reopen")
	}
	if a.save(false) != nil || copy.save(false) == nil {
		t.Fatal("lost update")
	}
	raw[40] ^= 1
	if os.WriteFile(a.path, raw, 0600) != nil {
		t.Fatal("io")
	}
	if _, e := openVault(dir, "alpha", pass, false); e == nil {
		t.Fatal("altered vault")
	}
}
func TestSingleClaim(t *testing.T) {
	v := testVault()
	n := strings.Repeat("a", 32)
	p, e := v.sign("disk", n, when)
	if e != nil {
		t.Fatal(e)
	}
	b, _ := enc.DecodeString(p.Message)
	for _, secret := range []string{"123.4", "studio", "firewall", "Chrome", "darwin"} {
		if bytes.Contains(b, []byte(secret)) {
			t.Fatal("excess disclosure")
		}
	}
	if _, e = verify(p, v.pin(), n, when.Unix()); e != nil {
		t.Fatal(e)
	}
	for _, tc := range []struct {
		key, code string
		t         int64
	}{{v.pin(), n, 900}, {v.pin(), n, -1}, {testVault().pin(), n, 0}, {v.pin(), "wrong", 0}} {
		if _, e = verify(p, tc.key, tc.code, when.Unix()+tc.t); e == nil {
			t.Fatal("invalid result accepted")
		}
	}
	p.Message = enc.EncodeToString(bytes.ReplaceAll(b, []byte("enabled"), []byte("review")))
	if _, e = verify(p, v.pin(), n, when.Unix()); e == nil {
		t.Fatal("tamper accepted")
	}
	for _, id := range []string{"edge", "updates", "unrecognized"} {
		if _, e = v.sign(id, n, when); e == nil {
			t.Fatal("policy bypass")
		}
	}
	if _, e = v.sign("disk", n, when.Add(15*time.Minute)); e == nil {
		t.Fatal("expired signing")
	}
}
func TestExercise(t *testing.T) {
	for _, tc := range []string{"allowed", "replay", "forged", "future", "expired", "revoked", "sameOrg", "keyReuse", "recipient", "topic", "oldPolicy", "lowSequence", "tooMany"} {
		t.Run(tc, func(t *testing.T) {
			now := when.Unix()
			r, v := exercise(now)
			switch tc {
			case "replay":
				v[2] = v[1]
			case "forged":
				v[1].Signature[1] ^= 1
			case "future":
				now -= 11
			case "expired":
				now += 1790
			case "revoked":
				r.Members[2].MayShare = false
			case "sameOrg":
				r.Members[2].Org = r.Members[1].Org
			case "keyReuse":
				r.Members = append(r.Members, r.Members[0])
			case "recipient":
				r.Audience = "public"
			case "topic":
				r.Topic = "other"
			case "oldPolicy":
				r.Epoch = "exercise-2"
			case "lowSequence":
				pub, k, _ := ed25519.GenerateKey(nil)
				r.Members[0].Key = pub
				v[0].Body.Sequence = false
				v[0] = signVote(v[0].Body, k)
			case "tooMany":
				v = append(v, make([]signedVote, 128)...)
			}
			if release(r, v, now) != (tc == "allowed") {
				t.Fatal("unexpected disclosure")
			}
		})
	}
}
func TestAPI(t *testing.T) {
	now := time.Now()
	count, network := 0, 0
	c := &console{host: "127.0.0.1:23456", launch: "launch", dir: t.TempDir(), probe: func() Sample { count++; return fake() }, fetch: func() (catalog.Document, error) { network++; return baseline, nil }}
	post := func(host, origin, key, token, body string, want int) string {
		req := httptest.NewRequest("POST", "http://"+host+"/api", strings.NewReader(body))
		for k, v := range map[string]string{"Origin": "http://" + origin, "X-QuietSignal": key, "X-Session": token, "Content-Type": "application/json"} {
			req.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		c.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("wanted %d got %d", want, w.Code)
		}
		return w.Body.String()
	}
	call := func(token, body string, want int) string { return post(c.host, c.host, c.launch, token, body, want) }
	create := `{"Action":"create","ID":"studio","Password":"test-test-12345678"}`
	post("invalid", c.host, c.launch, "", create, 403)
	post(c.host, "foreign", c.launch, "", create, 403)
	post(c.host, c.host, "", "", "{}", 403)
	call("", strings.Repeat("a", 4097), 400)
	call("", create+"{}", 400)
	var v view
	if json.Unmarshal([]byte(call("", create, 200)), &v) != nil || v.Session == "" || v.Sample.At != 0 || count != 0 || network != 0 {
		t.Fatal("implicit scan")
	}
	call("", create, 409)
	call("invalid", `{"Action":"check"}`, 401)
	call(v.Session, `{"Action":"watch"}`, 200)
	c.tick(now.Add(6 * time.Minute))
	if count != 2 || network != 0 {
		t.Fatal(count, network)
	}
	call(v.Session, `{"Action":"stop"}`, 200)
	c.tick(now.Add(14 * time.Minute))
	if count != 2 {
		t.Fatal("watch did not stop")
	}
	call(v.Session, `{"Action":"watch","Online":true}`, 200)
	if network != 1 {
		t.Fatal("online watch")
	}
	until := c.idle
	call(v.Session, `{"Action":"view"}`, 200)
	if !c.idle.Equal(until) {
		t.Fatal("poll refreshed timeout")
	}
	c.tick(now.Add(31 * time.Minute))
	if c.v != nil || c.session != "" || c.watching || network != 1 {
		t.Fatal("expired session")
	}
	call(v.Session, `{"Action":"view"}`, 401)
	call("", strings.Replace(create, "create", "unlock", 1), 200)
	call(v.Session, `{"Action":"view"}`, 401)
	call(c.session, `{"Action":"lock"}`, 200)
	if c.v != nil {
		t.Fatal("lock")
	}
}
func TestInteroperabilityFixture(t *testing.T) {
	dir := os.Getenv("QS_SYNTHETIC_TEST_DIR")
	if dir == "" {
		return
	}
	v := testVault()
	v.state.Sample.At = time.Now().Unix()
	n := fmt.Sprintf("%x", entropy(16))
	p, e := v.sign("disk", n, time.Now())
	if e != nil {
		t.Fatal(e)
	}
	b, _ := json.Marshal(p)
	if os.WriteFile(filepath.Join(dir, "proof.json"), b, 0600) != nil || os.WriteFile(filepath.Join(dir, "values.txt"), []byte(v.pin()+"\n"+n), 0600) != nil {
		t.Fatal("fixture")
	}
}
func TestApprovedFloor(t *testing.T) {
	v := testVault()
	v.state.Floors = map[string]string{"chrome": "124.0.0.0"}
	code := fmt.Sprintf("%x", entropy(16))
	p, e := v.sign("chrome", code, when)
	if e != nil {
		t.Fatal(e)
	}
	c, e := verify(p, v.pin(), code, when.Unix())
	if e != nil || c.Minimum != "124.0.0.0" || c.Result != "below" {
		t.Fatal("wrong rule")
	}
	if v.state.Sample.Items[3].State != "found" {
		t.Fatal("mutated reading")
	}
	b, _ := enc.DecodeString(p.Message)
	if bytes.Contains(b, []byte("123.4.5.6")) {
		t.Fatal("installed version disclosed")
	}
	v.state.Sample.Items[3].State = "partial"
	if _, e = v.sign("chrome", code, when); e == nil {
		t.Fatal("unreadable copy signed")
	}
}
func TestAcceptance(t *testing.T) {
	var buf bytes.Buffer
	for _, tc := range []struct {
		name, os, input string
		ok              bool
	}{{"all", "windows", "yes\nyes\nyes\nyes\nyes\nyes\n", true}, {"exit", "darwin", "no", false}, {"unsupported", "linux", "yes", false}, {"disagree", "windows", "yes\nyes\nyes\nyes\nno\nyes\n", false}, {"incomplete", "darwin", "yes\nyes\nyes\nyes\nyes\nyes\n", false}} {
		t.Run(tc.name, func(t *testing.T) {
			read := func() Sample {
				if tc.name == "exit" || tc.os == "linux" {
					t.Fatal("unauthorized read")
				}
				s := fake()
				s.OS = tc.os
				if tc.os == "windows" {
					s.Items[2].State = "none-listed"
				}
				return s
			}
			e := confirmNative(strings.NewReader(tc.input), &buf, tc.os, "amd64", read)
			if (e == nil) != tc.ok {
				t.Fatal(tc.name, e)
			}
		})
	}
}
func TestConsentBindsDisplayedResult(t *testing.T) {
	v, e := openVault(t.TempDir(), "studio", "only for a local test", true)
	if e != nil {
		t.Fatal(e)
	}
	v.state.Sample = fake()
	v.state.Sample.At = time.Now().Unix()
	c := &console{host: "127.0.0.1:23456", launch: "launch", v: v, session: "session", idle: time.Now().Add(time.Hour), until: time.Now().Add(time.Hour)}
	submit := func(q request, want int) {
		b, _ := json.Marshal(q)
		r := httptest.NewRequest("POST", "http://"+c.host+"/api", bytes.NewReader(b))
		for k, v := range map[string]string{"Origin": "http://" + c.host, "X-QuietSignal": "launch", "X-Session": "session", "Content-Type": "application/json"} {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		c.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("wanted %d got %d", want, w.Code)
		}
		if want == 200 {
			var p Proof
			if json.Unmarshal(w.Body.Bytes(), &p) != nil {
				t.Fatal("response")
			}
			if _, e := verify(p, c.v.pin(), q.Value, time.Now().Unix()); e != nil {
				t.Fatal(e)
			}
		}
	}
	q := request{Action: "sign", Value: strings.Repeat("a", 32), Item: "disk", Expected: "enabled", Observed: v.state.Sample.At}
	submit(q, 200)
	q.Observed--
	submit(q, 422)
	q.Observed++
	q.Expected = "review"
	submit(q, 422)
	q.Item = "edge"
	q.Minimum = "121.0.0.0"
	q.Expected = "meets"
	v.state.Floors = map[string]string{"edge": q.Minimum}
	submit(q, 200)
	v.state.Floors["edge"] = "122.0.0.0"
	submit(q, 422)
}
