package catalog

import (
	"bytes"
	"compress/gzip"
	"strings"
	"testing"
)

func TestInputs(t *testing.T) {
	raw := `{"version":"2026.12.18","released":"2026-12-18T00:00:00Z","rows":[["CVE-2026-1234","X","Y","2026-12-18"],["CVE-2026-1235","X","Z","2026-12-17"]]}`
	d, e := Decode([]byte(raw), false)
	if e != nil {
		t.Fatal(e)
	}
	var buf bytes.Buffer
	g := gzip.NewWriter(&buf)
	g.Write([]byte(raw))
	g.Close()
	if z, e := Decode(buf.Bytes(), false); e != nil || z.Summary() != d.Summary() {
		t.Fatal("gzip projection")
	}
	for _, b := range [][]byte{[]byte(raw + "{}"), []byte(strings.Replace(raw, "1234", "1235", 1)), []byte(strings.Replace(raw, "Y", "", 1)), []byte(strings.Replace(raw, "2026-12-17", "2026-12-19", 1)), buf.Bytes()[:buf.Len()-2], make([]byte, Limit+1)} {
		if _, e = Decode(b, false); e == nil {
			t.Fatal("malformed input accepted")
		}
	}
}
