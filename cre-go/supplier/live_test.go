//go:build live

package main

import (
	"context"
	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
	"io"
	"net/http"
	"testing"
	"time"
)

func TestLiveCopies(t *testing.T) {
	c := &http.Client{Timeout: 9 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	_, e := exercise(t, time.Now(), func(ctx context.Context, q *web.Request) (*web.Response, error) {
		req, e := http.NewRequestWithContext(ctx, "GET", q.Url, nil)
		if e != nil {
			return nil, e
		}
		for k, v := range q.MultiHeaders {
			req.Header[k] = v.Values
		}
		res, e := c.Do(req)
		if e != nil {
			return nil, e
		}
		defer res.Body.Close()
		body, e := io.ReadAll(io.LimitReader(res.Body, 250001))
		t.Log(q.Url, res.StatusCode, len(body))
		return &web.Response{StatusCode: uint32(res.StatusCode), Body: body}, e
	})
	if e != nil {
		t.Fatal(e)
	}
}
