package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
	httpmock "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http/mock"
	"github.com/smartcontractkit/cre-sdk-go/capabilities/scheduler/cron"
	"github.com/smartcontractkit/cre-sdk-go/cre/testutils"
)

const sample = `<title>QuietSignal</title><div id="dashboard"></div><div id="demo-proof"></div></html>`

func digest(b string) string { sum := sha256.Sum256([]byte(b)); return hex.EncodeToString(sum[:]) }
func compressed(t *testing.T, s string) []byte {
	t.Helper()
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	if _, err := w.Write([]byte(s)); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}
func page(code uint32, body []byte, kind, enc string) *web.Response {
	return &web.Response{StatusCode: code, Body: body, MultiHeaders: map[string]*web.HeaderValues{
		"Content-Type": {Values: []string{kind}}, "content-ENCODING": {Values: []string{enc}},
	}}
}
func TestChecks(t *testing.T) {
	zipped := compressed(t, sample)
	for _, tc := range []struct {
		want string
		r    *web.Response
	}{
		{"matched", page(200, []byte(sample), "text/html", "")},
		{"matched", page(200, zipped, "Text/HTML; charset=utf-8", "gzip")},
		{"changed", page(200, []byte(sample+"new"), "text/html", "")},
		{"missing_content", page(200, []byte(strings.ReplaceAll(sample, "dashboard", "missing")), "text/html", "")},
		{"unexpected_type", page(200, []byte(sample), "text/plain", "")},
		{"redirect", page(302, nil, "", "")},
		{"http_error", page(503, nil, "", "")},
		{"http_error", page(404, nil, "", "")},
		{"request_failed", page(0, nil, "", "")},
		{"invalid_encoding", page(200, zipped[:len(zipped)-2], "text/html", "gzip")},
		{"invalid_encoding", page(200, []byte(sample), "text/html", "br")},
		{"too_large", page(200, make([]byte, maxWire+1), "text/html", "")},
		{"too_large", page(200, compressed(t, strings.Repeat("x", maxHTML+1)), "text/html", "gzip")},
	} {
		t.Run(tc.want, func(t *testing.T) {
			got := inspect(tc.r, digest(sample))
			if got.State != tc.want || got.HTTP != int64(tc.r.StatusCode) {
				t.Fatalf("%+v", got)
			}
		})
	}
}
func load(t *testing.T, mode string) *Config {
	t.Helper()
	data, err := os.ReadFile("config." + mode + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var c Config
	if err := json.Unmarshal(data, &c); err != nil {
		t.Fatal(err)
	}
	if c.Mode != mode {
		t.Fatal("wrong profile")
	}
	return &c
}
func TestProfiles(t *testing.T) {
	for _, mode := range []string{"local-simulation", "staging"} {
		c := load(t, mode)
		wf, err := InitWorkflow(c, nil, nil)
		if err != nil || len(wf) != 1 || wf[0].CapabilityID() != cron.Trigger(&cron.Config{}).CapabilityID() {
			t.Fatal("invalid trigger", err)
		}
		for _, item := range []*string{&c.MainSHA256, &c.MirrorSHA256, &c.Mode, &c.Schedule} {
			original := *item
			*item = "invalid"
			if _, err := InitWorkflow(c, nil, nil); err == nil {
				t.Fatal("invalid setting accepted")
			}
			*item = original
		}
	}
}

type transport func(context.Context, *web.Request) (*web.Response, error)

func runCheck(t *testing.T, c *Config, now time.Time, send transport) *Report {
	t.Helper()
	rt := testutils.NewRuntime(t, testutils.Secrets{})
	rt.SetTimeProvider(func() time.Time { return now })
	mock, err := httpmock.NewClientCapability(t)
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]int{}
	mock.SendRequest = func(ctx context.Context, in *web.Request) (*web.Response, error) {
		if in.Method != "GET" || (in.Url != home && in.Url != mirror) || len(in.Body) != 0 ||
			in.Timeout.AsDuration() != 8*time.Second || len(in.MultiHeaders) != 3 ||
			in.GetMultiHeaders()["Accept-Encoding"].GetValues()[0] != "gzip" {
			t.Error("invalid request")
			return nil, errors.New("rejected")
		}
		seen[in.Url]++
		return send(ctx, in)
	}
	report, err := onCronTrigger(c, rt, &cron.Payload{})
	if err != nil {
		t.Fatal(err)
	}
	if len(report.Sites) != 2 || seen[home] == 0 || seen[mirror] == 0 || report.CheckedUTC != now.UTC().Format(time.RFC3339) {
		t.Fatalf("invalid report %+v", report)
	}
	raw, err := json.Marshal(report)
	if err != nil {
		t.Fatal(err)
	}
	logs := bytes.Join(rt.GetLogs(), nil)
	if !bytes.Contains(logs, []byte("QuietSignal website check")) {
		t.Fatal("missing log line")
	}
	for _, value := range []string{"sensitive-error", "sensitive-body", "<title>"} {
		if bytes.Contains(logs, []byte(value)) || bytes.Contains(raw, []byte(value)) {
			t.Fatal("raw information disclosed")
		}
	}
	return report
}
func TestIsolatedFailure(t *testing.T) {
	for _, which := range []string{"timeout", "server", "changed", "healthy"} {
		t.Run(which, func(t *testing.T) {
			c := load(t, "staging")
			c.MainSHA256 = digest(sample)
			c.MirrorSHA256 = digest(sample)
			r := runCheck(t, c, time.Unix(99, 0), func(_ context.Context, in *web.Request) (*web.Response, error) {
				if in.Url == home {
					switch which {
					case "timeout":
						return nil, errors.New("timeout sensitive-error")
					case "server":
						return page(503, []byte("sensitive-body"), "text/html", ""), nil
					case "changed":
						return page(200, []byte(sample+"sensitive-body"), "text/html", ""), nil
					}
				}
				return page(200, []byte(sample), "text/html", ""), nil
			})
			want := map[string]string{"timeout": "request_failed", "server": "http_error", "changed": "changed", "healthy": "matched"}[which]
			if r.Sites[0].Result.State != want || r.Sites[1].Result.State != "matched" || r.NeedsReview != (which != "healthy") {
				t.Fatalf("%+v", r)
			}
		})
	}
}
