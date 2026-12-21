package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
	httpmock "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http/mock"
	"github.com/smartcontractkit/cre-sdk-go/capabilities/scheduler/cron"
	"github.com/smartcontractkit/cre-sdk-go/cre/testutils"
	"quietsignal-cre/catalog"
	"testing"
	"time"
)

func exercise(t *testing.T, now time.Time, send func(context.Context, *web.Request) (*web.Response, error)) (*Result, error) {
	t.Helper()
	rt := testutils.NewRuntime(t, testutils.Secrets{})
	rt.SetTimeProvider(func() time.Time { return now })
	m, e := httpmock.NewClientCapability(t)
	if e != nil {
		t.Fatal(e)
	}
	m.SendRequest = func(ctx context.Context, q *web.Request) (*web.Response, error) {
		if q.Method != "GET" || q.Url != catalog.Source && q.Url != catalog.Mirror || len(q.Body) > 0 || q.Timeout.AsDuration() > 10*time.Second {
			t.Fatal("unexpected request")
		}
		return send(ctx, q)
	}
	res, e := check(&Config{cadence, "staging"}, rt, &cron.Payload{})
	if e == nil {
		b, _ := json.Marshal(res.Statement)
		h := sha256.Sum256(b)
		if res.PayloadSHA256 != hex.EncodeToString(h[:]) || !bytes.Contains(bytes.Join(rt.GetLogs(), nil), []byte("QuietSignal supplier check")) {
			t.Fatal("missing report binding or log")
		}
		t.Log("QuietSignal supplier check", res.Statement.Catalog)
	}
	return res, e
}
func TestAgreement(t *testing.T) {
	if _, e := InitWorkflow(&Config{"* * * * * *", "staging"}, nil, nil); e == nil {
		t.Fatal("schedule")
	}
	if _, e := InitWorkflow(&Config{cadence, "staging"}, nil, nil); e != nil {
		t.Fatal(e)
	}
	for _, mode := range []string{"match", "mismatch", "expired", "future", "missing", "large", "badJSON"} {
		t.Run(mode, func(t *testing.T) {
			now := time.Date(2026, 12, 19, 0, 0, 0, 0, time.UTC)
			if mode == "expired" {
				now = now.Add(7 * 24 * time.Hour)
			}
			if mode == "future" {
				now = now.Add(-48 * time.Hour)
			}
			res, e := exercise(t, now, func(_ context.Context, q *web.Request) (*web.Response, error) {
				raw := `{"catalogVersion":"2026.12.18","dateReleased":"2026-12-18T00:00:00Z","count":1,"vulnerabilities":[{"cveID":"CVE-2026-1234","vendorProject":"Example","product":"Product","dateAdded":"2026-12-17"}]}`
				if q.Url == catalog.Mirror {
					raw = `{"version":"2026.12.18","released":"2026-12-18T00:00:00Z","rows":[["CVE-2026-1234","Example","Product","2026-12-17"]]}`
					if mode == "mismatch" {
						raw = string(bytes.ReplaceAll([]byte(raw), []byte("Example"), []byte("Other")))
					}
				}
				r := &web.Response{StatusCode: 200, Body: []byte(raw)}
				switch mode {
				case "missing":
					r.StatusCode = 404
				case "large":
					r.Body = make([]byte, 250001)
				case "badJSON":
					r.Body = []byte("{")
				}
				return r, nil
			})
			if (e == nil) != (mode == "match") || (e != nil && res != nil) {
				t.Fatal("unexpected result", res, e)
			}
		})
	}
}
