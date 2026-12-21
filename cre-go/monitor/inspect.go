package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"strings"

	web "github.com/smartcontractkit/cre-sdk-go/capabilities/networking/http"
)

// Keep the compressed input below CRE's response quota and bound decompression separately.
const maxWire = 245000
const maxHTML = 850000

type Observation struct {
	State  string `json:"state"`
	HTTP   int64  `json:"http"`
	SHA256 string `json:"observedSHA256,omitempty"`
}

func singleHeader(r *web.Response, key string) string {
	var fields []string
	for name, v := range r.GetMultiHeaders() {
		if strings.EqualFold(name, key) {
			fields = append(fields, v.GetValues()...)
		}
	}
	if len(fields) == 0 {
		// Older transports return only the single-value map.
		for name, v := range r.GetHeaders() {
			if strings.EqualFold(name, key) {
				fields = append(fields, v)
			}
		}
	}
	if len(fields) != 1 {
		return ""
	}
	return strings.TrimSpace(fields[0])
}

func inspect(r *web.Response, expected string) Observation {
	result := Observation{HTTP: int64(r.StatusCode), State: "http_error"}
	if r.StatusCode == 0 {
		result.State = "request_failed"
		return result
	}
	if r.StatusCode >= 300 && r.StatusCode < 400 {
		result.State = "redirect"
		return result
	}
	if r.StatusCode != 200 {
		return result
	}
	kind, _, _ := strings.Cut(singleHeader(r, "content-type"), ";")
	if !strings.EqualFold(strings.TrimSpace(kind), "text/html") {
		result.State = "unexpected_type"
		return result
	}
	if len(r.Body) > maxWire {
		result.State = "too_large"
		return result
	}
	body := r.Body
	enc := strings.ToLower(singleHeader(r, "content-encoding"))
	if enc == "gzip" || (enc == "" && bytes.HasPrefix(body, []byte{0x1f, 0x8b})) {
		result.State = "invalid_encoding"
		z, err := gzip.NewReader(bytes.NewReader(body))
		if err != nil {
			return result
		}
		defer z.Close()
		body, err = io.ReadAll(io.LimitReader(z, maxHTML+1))
		if err != nil {
			return result
		}
	} else if enc != "" && enc != "identity" {
		result.State = "invalid_encoding"
		return result
	}
	if len(body) > maxHTML {
		result.State = "too_large"
		return result
	}
	digest := sha256.Sum256(body)
	result.SHA256 = hex.EncodeToString(digest[:])
	for _, marker := range []string{"<title>QuietSignal", `id="dashboard"`, `id="demo-proof"`, "</html>"} {
		if !bytes.Contains(body, []byte(marker)) {
			result.State = "missing_content"
			return result
		}
	}
	result.State = "changed"
	if result.SHA256 == expected {
		result.State = "matched"
	}
	return result
}
