package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
	"github.com/smartcontractkit/cre-sdk-go/capabilities/scheduler/cron"
	"github.com/smartcontractkit/cre-sdk-go/cre"
	"google.golang.org/protobuf/types/known/durationpb"
	"log/slog"
	"quietsignal-cre/catalog"
	"time"
)

type Config struct {
	Schedule string `json:"schedule"`
	Mode     string `json:"mode"`
}
type Statement struct {
	Purpose                string
	Catalog                catalog.Summary
	CheckedUTC, ExpiresUTC string
}
type Result struct {
	Statement                   Statement
	PayloadSHA256, RawReportHex string
}

const cadence = "0 0 * * * *"

func InitWorkflow(c *Config, _ *slog.Logger, _ cre.SecretsProvider) (cre.Workflow[*Config], error) {
	if c == nil || c.Schedule != cadence || (c.Mode != "local-simulation" && c.Mode != "staging") {
		return nil, errors.New("simulation configuration required")
	}
	return cre.Workflow[*Config]{cre.Handler(cron.Trigger(&cron.Config{Schedule: c.Schedule}), check)}, nil
}
func read(origin string, _ *slog.Logger, s *web.SendRequester) (catalog.Summary, error) {
	if origin != catalog.Source && origin != catalog.Mirror {
		return catalog.Summary{}, errors.New("unknown public feed")
	}
	r, e := s.SendRequest(&web.Request{Url: origin, Method: "GET", Timeout: durationpb.New(9 * time.Second), MultiHeaders: map[string]*web.HeaderValues{
		"Accept-Encoding": {Values: []string{"gzip"}}, "Accept": {Values: []string{"application/json"}}},
		CacheSettings: &web.CacheSettings{Store: false, MaxAge: durationpb.New(0)}}).Await()
	if e != nil || r == nil || r.StatusCode != 200 || len(r.Body) > 250000 {
		return catalog.Summary{}, errors.New("public source unavailable or too large")
	}
	d, e := catalog.Decode(r.Body, origin == catalog.Source)
	if e != nil {
		return catalog.Summary{}, e
	}
	return d.Summary(), nil
}
func check(c *Config, rt cre.Runtime, _ *cron.Payload) (*Result, error) {
	now := rt.Now().UTC()
	var summary catalog.Summary
	for i, origin := range []string{catalog.Source, catalog.Mirror} {
		s, e := web.SendRequest(origin, rt, &web.Client{}, read, cre.ConsensusIdenticalAggregation[catalog.Summary]()).Await()
		if e != nil || !s.ValidAt(now) {
			return nil, errors.New("no fresh catalog agreement")
		}
		if i > 0 && s != summary {
			return nil, errors.New("catalog copies differ")
		}
		summary = s
	}
	expiry := now.Add(2 * time.Hour)
	released, _ := time.Parse(time.RFC3339, summary.Released)
	if limit := released.Add(7 * 24 * time.Hour); expiry.After(limit) {
		expiry = limit
	}
	st := Statement{"quietsignal/kev-copy-check/v1/" + c.Mode, summary, now.Format(time.RFC3339), expiry.Format(time.RFC3339Nano)}
	b, e := json.Marshal(st)
	if e != nil {
		return nil, e
	}
	h := sha256.Sum256(b)
	report, e := rt.GenerateReport(&cre.ReportRequest{EncodedPayload: h[:], EncoderName: "evm", SigningAlgo: "ecdsa", HashingAlgo: "keccak256"}).Await()
	if e != nil || report == nil || !bytes.Equal(report.Body(), h[:]) {
		return nil, errors.New("CRE report unavailable or payload differs")
	}
	rt.Logger().Info("QuietSignal supplier check", "version", summary.Version, "count", summary.Count, "catalogSHA256", summary.Digest, "expiresUTC", st.ExpiresUTC)
	return &Result{st, hex.EncodeToString(h[:]), hex.EncodeToString(report.RawReport())}, nil
}
