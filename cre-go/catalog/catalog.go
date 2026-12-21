// Package catalog defines the one public projection shared by the console and CRE.
// It has no knowledge of people, devices, customers, or network credentials.
package catalog

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode"
)

const Source = "https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json"
const Mirror = "https://quietsignal.netlify.app/.netlify/functions/kev-catalog"
const Limit = 8 << 20

type Row [4]string
type Document struct {
	Version  string `json:"version"`
	Released string `json:"released"`
	Rows     []Row  `json:"rows"`
}
type Summary struct {
	Version, Released, Digest string
	Count                     int
}

var bad = errors.New("invalid public catalog")
var id = regexp.MustCompile(`^CVE-[0-9]{4}-[0-9]{4,12}$`)
var ver = regexp.MustCompile(`^[0-9]{4}\.[0-9]{2}\.[0-9]{2}(\.[0-9]+)?$`)

func Decode(b []byte, raw bool) (Document, error) {
	var d Document
	if len(b) > Limit {
		return d, bad
	}
	if bytes.HasPrefix(b, []byte{31, 139}) {
		r, e := gzip.NewReader(bytes.NewReader(b))
		if e != nil {
			return d, bad
		}
		defer r.Close()
		b, e = io.ReadAll(io.LimitReader(r, Limit+1))
		if e != nil || len(b) > Limit {
			return d, bad
		}
	}
	if raw {
		var input struct {
			CatalogVersion, DateReleased string
			Count                        int
			Vulnerabilities              []struct{ CveID, VendorProject, Product, DateAdded string }
		}
		if json.Unmarshal(b, &input) != nil || input.Count != len(input.Vulnerabilities) {
			return d, bad
		}
		d.Version, d.Released = input.CatalogVersion, input.DateReleased
		for _, r := range input.Vulnerabilities {
			d.Rows = append(d.Rows, Row{r.CveID, r.VendorProject, r.Product, r.DateAdded})
		}
	} else {
		var proj struct {
			Version, Released string
			Rows              [][]string
		}
		if json.Unmarshal(b, &proj) != nil {
			return d, bad
		}
		d.Version, d.Released = proj.Version, proj.Released
		for _, row := range proj.Rows {
			if len(row) != 4 {
				return d, bad
			}
			d.Rows = append(d.Rows, Row(row))
		}
	}
	t, e := time.Parse(time.RFC3339, d.Released)
	if e != nil || !ver.MatchString(d.Version) || !strings.HasPrefix(d.Version, t.UTC().Format("2006.01.02")) || len(d.Rows) < 1 || len(d.Rows) > 50000 {
		return Document{}, bad
	}
	seen := map[string]bool{}
	for _, r := range d.Rows {
		date, err := time.Parse("2006-01-02", r[3])
		if err != nil || date.After(t) || !id.MatchString(r[0]) || seen[r[0]] {
			return Document{}, bad
		}
		for _, s := range r[1:3] {
			if strings.TrimSpace(s) == "" || len(s) > 500 || strings.IndexFunc(s, unicode.IsControl) != -1 {
				return Document{}, bad
			}
		}
		seen[r[0]] = true
	}
	sort.Slice(d.Rows, func(i, j int) bool { return d.Rows[i][0] < d.Rows[j][0] })
	return d, nil
}
func (d Document) Summary() Summary {
	b, _ := json.Marshal(d)
	return Summary{d.Version, d.Released, fmt.Sprintf("%x", sha256.Sum256(b)), len(d.Rows)}
}
func (s Summary) ValidAt(now time.Time) bool {
	t, e := time.Parse(time.RFC3339, s.Released)
	return e == nil && !t.After(now) && now.Sub(t) < 7*24*time.Hour && s.Count > 0
}
func (d Document) Accept(next Document, now time.Time) bool {
	old, _ := time.Parse(time.RFC3339, d.Released)
	stamp, _ := time.Parse(time.RFC3339, next.Released)
	if !next.Summary().ValidAt(now) {
		return false
	}
	if stamp.Equal(old) {
		return next.Summary() == d.Summary()
	}
	if stamp.Before(old) || len(next.Rows) < len(d.Rows) {
		return false
	}
	ids := make(map[string]struct{}, len(next.Rows))
	for _, r := range next.Rows {
		ids[r[0]] = struct{}{}
	}
	for _, r := range d.Rows {
		if _, ok := ids[r[0]]; !ok {
			return false
		}
	}
	return true
}
