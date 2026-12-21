package main

import (
	"bytes"
	"crypto/subtle"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"quietsignal/device/catalog"
	"runtime"
	"sync"
	"time"
)

//go:embed console.html
var page []byte

//go:embed snapshot.json
var bundled []byte
var baseline = func() catalog.Document {
	d, e := catalog.Decode(bundled, false)
	if e != nil {
		panic("invalid bundled catalog")
	}
	return d
}()

type console struct {
	mu                             sync.Mutex
	host, dir, launch, session     string
	v                              *Vault
	idle, until, checkDue, feedDue time.Time
	watching, online               bool
	notice                         string
	probe                          func() Sample
	fetch                          func() (catalog.Document, error)
}
type request struct {
	Action, ID, Password, Item, Value, Minimum, Expected string
	Observed                                             int64
	Online                                               bool
}
type view struct {
	ID, Pin, Session, Notice, Rules     string
	Sample                              Sample
	History                             []Event
	Feed                                catalog.Summary
	Matches                             []Match
	Floors                              map[string]string
	Checks                              map[string]string
	Refreshed, Until, CheckDue, FeedDue int64
	Watching, Online, Current           bool
}

func snapshot(v *Vault, now time.Time) view {
	w := v.state
	feed := w.Feed.Summary()
	out := view{ID: v.id, Pin: v.pin(), Rules: rules, Sample: w.Sample, History: w.History, Feed: feed, Matches: matches(w.Sample, w.Feed), Floors: w.Floors, Checks: map[string]string{}, Refreshed: w.Refreshed, Current: feed.ValidAt(now)}
	for _, r := range w.Sample.Items {
		if f := w.Floors[r.ID]; f != "" {
			versions := r.Versions
			if r.State == "partial" {
				versions = append(versions, "")
			}
			out.Checks[r.ID] = assess(versions, f)
		}
	}
	return out
}
func fetchFeed() (catalog.Document, error) {
	client := &http.Client{Timeout: 18 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, e := client.Get(catalog.Source)
	if e != nil {
		return catalog.Document{}, denied
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return catalog.Document{}, denied
	}
	b, e := io.ReadAll(io.LimitReader(res.Body, catalog.Limit+1))
	if e != nil {
		return catalog.Document{}, denied
	}
	return catalog.Decode(b, true)
}
func (c *console) lock() {
	if c.v != nil {
		c.v.forget()
	}
	c.v = nil
	c.session = ""
	c.watching = false
	c.online = false
	c.notice = ""
	c.checkDue = time.Time{}
	c.feedDue = time.Time{}
}
func (c *console) expired(now time.Time) bool { return !now.Before(c.idle) || !now.Before(c.until) }
func (c *console) refresh(now time.Time) {
	d, e := c.fetch()
	if e != nil || c.v.state.update(d, now) != nil {
		c.notice = "Refresh failed or this copy could not be trusted. Kept the last accepted edition."
	} else {
		c.notice = "Public catalog checked. Software matching stayed on this computer."
	}
	c.feedDue = now.Add(time.Hour)
}
func (c *console) commit() bool {
	if e := c.v.save(false); e != nil {
		c.lock()
		return false
	}
	return true
}
func (c *console) tick(now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.v == nil {
		return
	}
	if c.expired(now) {
		c.lock()
		return
	}
	if !c.watching {
		return
	}
	changed := false
	if !now.Before(c.checkDue) {
		c.v.state.record(c.probe())
		c.checkDue = now.Add(5 * time.Minute)
		changed = true
	}
	if c.online && !now.Before(c.feedDue) {
		c.refresh(now)
		changed = true
	}
	if changed {
		c.commit()
	}
}
func same(a, b string) bool { return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }
func (c *console) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	if r.Host != c.host || r.URL.RawQuery != "" {
		w.WriteHeader(403)
		return
	}
	if r.Method == "GET" && r.URL.Path == "/" {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(page)
		return
	}
	if r.Method != "POST" || r.URL.Path != "/api" || r.Header.Get("Origin") != "http://"+c.host || r.Header.Get("Content-Type") != "application/json" || !same(c.launch, r.Header.Get("X-QuietSignal")) {
		w.WriteHeader(403)
		return
	}
	body, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
	var q request
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	if e != nil || dec.Decode(&q) != nil || dec.Decode(new(any)) != io.EOF {
		w.WriteHeader(400)
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if c.v != nil && c.expired(now) {
		c.lock()
	}
	start := q.Action == "create" || q.Action == "unlock"
	if start {
		if c.v != nil {
			w.WriteHeader(409)
			return
		}
		v, e := openVault(c.dir, q.ID, q.Password, q.Action == "create")
		if e != nil {
			w.WriteHeader(403)
			return
		}
		c.v = v
		c.session = enc.EncodeToString(entropy(32))
		c.until = now.Add(8 * time.Hour)
	} else if c.v == nil || !same(c.session, r.Header.Get("X-Session")) {
		w.WriteHeader(401)
		return
	}
	if q.Action != "view" {
		c.idle = now.Add(30 * time.Minute)
	}
	w.Header().Set("Content-Type", "application/json")
	respond := func(v any) { _ = json.NewEncoder(w).Encode(v) }
	dirty := false
	switch q.Action {
	case "create", "unlock", "view", "stay":
	case "lock":
		c.lock()
		respond(struct{}{})
		return
	case "watch", "check":
		if q.Action == "watch" {
			c.watching = true
			c.online = q.Online
			c.feedDue = time.Time{}
		}
		c.v.state.record(c.probe())
		c.checkDue = time.Now().Add(5 * time.Minute)
		dirty = true
		if q.Action == "watch" && c.online {
			c.refresh(time.Now())
		}
	case "stop":
		c.watching = false
		c.online = false
	case "refresh":
		c.refresh(now)
		dirty = true
	case "floor":
		if names[q.Item] == "" || q.Value != "" && !versionRE.MatchString(q.Value) {
			w.WriteHeader(400)
			return
		}
		if c.v.state.Floors == nil {
			c.v.state.Floors = map[string]string{}
		}
		if c.v.state.Floors[q.Item] != q.Value {
			c.v.state.Floors[q.Item] = q.Value
			c.v.state.event(now.Unix(), labels[q.Item]+" minimum changed. Review the latest device result.")
			dirty = true
		}
	case "sign":
		expected := ""
		for _, r := range c.v.state.Sample.Items {
			if r.ID == q.Item {
				expected = r.State
				if names[r.ID] != "" {
					expected = assess(r.Versions, q.Minimum)
				}
			}
		}
		if expected == "" || q.Expected != expected || c.v.state.Sample.At != q.Observed || q.Minimum != c.v.state.Floors[q.Item] {
			w.WriteHeader(422)
			return
		}
		proof, e := c.v.sign(q.Item, q.Value, now)
		if e != nil {
			w.WriteHeader(422)
			return
		}
		c.v.state.event(now.Unix(), "Created a signed result for "+labels[q.Item]+". Delivery is manual.")
		if !c.commit() {
			w.WriteHeader(503)
			return
		}
		respond(proof)
		return
	default:
		w.WriteHeader(400)
		return
	}
	if dirty && !c.commit() {
		w.WriteHeader(503)
		return
	}
	out := snapshot(c.v, time.Now())
	out.Notice = c.notice
	out.Watching = c.watching
	out.Online = c.online
	if start {
		out.Session = c.session
	}
	out.Until = min(c.until.Unix(), c.idle.Unix())
	if c.watching {
		out.CheckDue = c.checkDue.Unix()
	}
	if c.online {
		out.FeedDue = c.feedDue.Unix()
	}
	respond(out)
}
func startConsole() error {
	cfg, e := os.UserConfigDir()
	if e != nil {
		return e
	}
	dir := filepath.Join(cfg, "QuietSignal", "local-v1")
	if e = os.MkdirAll(dir, 0700); e != nil {
		return e
	}
	l, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return e
	}
	defer l.Close()
	c := &console{host: l.Addr().String(), dir: dir, launch: enc.EncodeToString(entropy(32)), probe: scan, fetch: fetchFeed}
	go func() {
		for t := range time.Tick(10 * time.Second) {
			c.tick(t)
		}
	}()
	fmt.Printf("Open this private link on THIS computer. Keep the terminal open. Never share the link.\nhttp://%s/#%s\nPress Ctrl+C to stop.\n", c.host, c.launch)
	return (&http.Server{Handler: c, ReadTimeout: 5 * time.Second, WriteTimeout: 155 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 8192}).Serve(l)
}
func demo() view {
	now := time.Now()
	v := &Vault{id: "studio-example", state: Workspace{Seed: entropy(32), Feed: baseline, Floors: map[string]string{"chrome": "140.0.0.0"}}}
	s := Sample{"darwin", now.Add(-time.Minute).Unix(), []reading{{"disk", good, nil}, {"firewall", review, nil}, {"updates", unknown, nil}, {"chrome", "found", []string{"139.0.0.0"}}, {"edge", "found", []string{"140.0.0.0"}}}}
	old := s
	old.At -= 450
	old.Items = append([]reading(nil), s.Items...)
	old.Items[1].State = good
	v.state.record(old)
	v.state.record(s)
	out := snapshot(v, now)
	out.Pin = ""
	return out
}
func dispatch(args []string) error {
	switch args[0] {
	case "validate":
		return confirmNative(os.Stdin, os.Stdout, runtime.GOOS, runtime.GOARCH, scan)
	case "model":
		return json.NewEncoder(os.Stdout).Encode(struct {
			Rules     string
			Relations map[string][2]Kind
		}{rules, approved})
	case "console":
		return startConsole()
	case "demo":
		return json.NewEncoder(os.Stdout).Encode(demo())
	case "native":
		if runtime.GOOS != "darwin" && runtime.GOOS != "windows" {
			return errors.New("native checks require macOS or Windows")
		}
		s := scan()
		for i := range s.Items {
			s.Items[i].Versions = nil
		}
		return json.NewEncoder(os.Stdout).Encode(s)
	case "challenge":
		fmt.Println(hex.EncodeToString(entropy(16)))
		return nil
	case "verify":
		if len(args) == 4 {
			b, e := localFile(args[1], 4096)
			if e != nil {
				return e
			}
			var p Proof
			if json.Unmarshal(b, &p) != nil {
				return denied
			}
			cl, e := verify(p, args[2], args[3], time.Now().Unix())
			if e != nil {
				return errors.New("invalid, unexpected or expired result")
			}
			return json.NewEncoder(os.Stdout).Encode(cl)
		}
	case "drill":
		return drill()
	}
	return errors.New("usage: go run . [console|validate|native|model|drill|demo|challenge|verify FILE PIN CHALLENGE]")
}
