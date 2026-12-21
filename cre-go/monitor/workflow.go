package main

import (
	"encoding/hex"
	"errors"
	"log/slog"
	"time"

	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
	"github.com/smartcontractkit/cre-sdk-go/capabilities/scheduler/cron"
	"github.com/smartcontractkit/cre-sdk-go/cre"
	"google.golang.org/protobuf/types/known/durationpb"
)

const (
	home     = "https://quietsignal.netlify.app/"
	mirror   = "https://angelnycc.github.io/QuietSignal/"
	schedule = "0 */5 * * * *"
)

type Config struct {
	Mode         string `json:"mode"`
	Schedule     string `json:"schedule"`
	MainSHA256   string `json:"mainSHA256"`
	MirrorSHA256 string `json:"mirrorSHA256"`
}

type Report struct {
	Mode        string `json:"mode"`
	CheckedUTC  string `json:"checkedUTC"`
	NeedsReview bool   `json:"needsReview"`
	Sites       []Site `json:"sites"`
}

type Site struct {
	URL      string      `json:"url"`
	Baseline string      `json:"baselineSHA256"`
	Result   Observation `json:"result"`
}

func InitWorkflow(c *Config, _ *slog.Logger, _ cre.SecretsProvider) (cre.Workflow[*Config], error) {
	if c == nil || (c.Mode != "local-simulation" && c.Mode != "staging") || c.Schedule != schedule {
		return nil, errors.New("expected a simulation profile with the five-minute schedule")
	}
	for _, s := range []string{c.MainSHA256, c.MirrorSHA256} {
		b, err := hex.DecodeString(s)
		if err != nil || len(b) != 32 || hex.EncodeToString(b) != s {
			return nil, errors.New("each page needs a lowercase SHA-256 reference")
		}
	}
	return cre.Workflow[*Config]{
		cre.Handler(cron.Trigger(&cron.Config{Schedule: c.Schedule}), onCronTrigger),
	}, nil
}

func onCronTrigger(c *Config, rt cre.Runtime, _ *cron.Payload) (*Report, error) {
	report := &Report{Mode: c.Mode, CheckedUTC: rt.Now().UTC().Format(time.RFC3339)}
	client := &web.Client{}
	for _, site := range []Site{{URL: home, Baseline: c.MainSHA256}, {URL: mirror, Baseline: c.MirrorSHA256}} {
		// Each origin gets its own agreement. A failed check must not hide the other.
		obs, err := web.SendRequest(site, rt, client, fetch, cre.ConsensusIdenticalAggregation[Observation]()).Await()
		if err != nil || obs.State == "" {
			obs = Observation{State: "unverified"}
		}
		site.Result = obs
		report.Sites = append(report.Sites, site)
		if obs.State != "matched" {
			report.NeedsReview = true
		}
	}
	a, b := report.Sites[0].Result, report.Sites[1].Result
	rt.Logger().Info("QuietSignal website check", "mode", report.Mode, "utc", report.CheckedUTC,
		"main", a.State, "mainHTTP", a.HTTP, "mirror", b.State, "mirrorHTTP", b.HTTP, "needsReview", report.NeedsReview)
	return report, nil
}

func fetch(site Site, _ *slog.Logger, sender *web.SendRequester) (Observation, error) {
	if site.URL != home && site.URL != mirror {
		return Observation{}, errors.New("unknown site")
	}
	r, err := sender.SendRequest(&web.Request{
		Url: site.URL, Method: "GET", Timeout: durationpb.New(8 * time.Second),
		MultiHeaders: map[string]*web.HeaderValues{
			"Accept-Encoding": {Values: []string{"gzip"}},
			"Accept":          {Values: []string{"text/html"}},
			"Cache-Control":   {Values: []string{"no-cache"}},
		},
		CacheSettings: &web.CacheSettings{Store: false, MaxAge: durationpb.New(0)},
	}).Await()
	if err != nil || r == nil {
		return Observation{State: "request_failed"}, nil
	}
	// Nothing from the response body, headers or error messages enters logs or consensus.
	return inspect(r, site.Baseline), nil
}
