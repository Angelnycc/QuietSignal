//go:build live

package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"testing"
	"time"

	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
)

// Explicitly opt in to real HTTPS with the SDK test runtime. This is not cre workflow simulate.
func TestLivePages(t *testing.T) {
	client := &http.Client{Timeout: 8 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }}
	r := runCheck(t, load(t, "staging"), time.Now(), func(ctx context.Context, in *web.Request) (*web.Response, error) {
		req, err := http.NewRequestWithContext(ctx, in.Method, in.Url, nil)
		if err != nil {
			return nil, err
		}
		for k, v := range in.MultiHeaders {
			for _, s := range v.Values {
				req.Header.Add(k, s)
			}
		}
		out, err := client.Do(req)
		if err != nil {
			return nil, err
		}
		defer out.Body.Close()
		data, err := io.ReadAll(io.LimitReader(out.Body, maxWire+1))
		if err != nil {
			return nil, err
		}
		t.Logf("%s HTTP %d %d bytes", in.Url, out.StatusCode, len(data))
		return page(uint32(out.StatusCode), data, out.Header.Get("Content-Type"), out.Header.Get("Content-Encoding")), nil
	})
	data, err := json.Marshal(r)
	if err != nil {
		t.Fatal(err)
	}
	t.Log("SDK live check", string(data))
	if r.NeedsReview {
		t.Error("one or more live pages need review")
	}
}
