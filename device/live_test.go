//go:build live

package main

import (
	"testing"
	"time"
)

func TestPublicRefresh(t *testing.T) {
	fresh, e := fetchFeed()
	if e != nil {
		t.Fatal(e)
	}
	w := Workspace{Feed: baseline, Sample: fake()}
	if e = w.update(fresh, time.Now()); e != nil {
		t.Fatal(e)
	}
	t.Log("Public copy accepted", fresh.Summary(), "synthetic matches", len(matches(w.Sample, fresh)))
}
