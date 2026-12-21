package main

import (
	"errors"
	"quietsignal/device/catalog"
	"slices"
	"sort"
	"strings"
	"time"
)

// One in-memory graph per unlocked vault. No shared node or global member store.
type Kind string

const (
	tenant      Kind = "TenantContext"
	asset       Kind = "Device"
	dependency  Kind = "Dependency"
	supplier    Kind = "Supplier"
	advisory    Kind = "Advisory"
	observation Kind = "Observation"
	control     Kind = "Control"
	policy      Kind = "ConsentPolicy"
	evidence    Kind = "EvidenceBrief"
)

type Node struct {
	Kind  Kind
	Label string
}
type Edge struct{ From, Relation, To string }
type Graph struct {
	Nodes map[string]Node
	Edges []Edge
}

var approved = map[string][2]Kind{
	"OWNS": {tenant, asset}, "SETS": {tenant, policy}, "USES": {asset, dependency},
	"DEPENDS_ON": {dependency, dependency}, "PROVIDED_BY": {dependency, supplier},
	"REVIEW_FOR": {dependency, advisory}, "MEASURES": {observation, control},
	"OBSERVED_ON": {observation, asset}, "BOUND_BY": {observation, policy},
	"CITES": {evidence, observation}, "ALLOWS": {policy, evidence},
}

func (g *Graph) link(a, rel, b string) error {
	kinds, ok := approved[rel]
	if !ok || a == b || g.Nodes[a].Kind != kinds[0] || g.Nodes[b].Kind != kinds[1] {
		return errors.New("unsupported relationship")
	}
	edge := Edge{a, rel, b}
	if !slices.Contains(g.Edges, edge) {
		g.Edges = append(g.Edges, edge)
	}
	return nil
}
func (g Graph) next(id, rel string) []string {
	var ids []string
	for _, e := range g.Edges {
		if e.From == id && e.Relation == rel {
			ids = append(ids, e.To)
		}
	}
	return ids
}

var labels = map[string]string{"disk": "Disk encryption", "firewall": "Incoming firewall", "updates": "Software updates", "chrome": "Google Chrome", "edge": "Microsoft Edge", "darwin": "macOS", "windows": "Windows", "chromium": "Chromium", "google": "Google", "microsoft": "Microsoft", "apple": "Apple", "project": "Chromium project"}
var makers = map[string]string{"darwin": "apple", "windows": "microsoft", "chrome": "google", "edge": "microsoft", "chromium": "project"}

// Deliberately narrow, versioned aliases. Android-only and unknown editions do not match.
func relates(r catalog.Row) string {
	switch r[1] {
	case "Google":
		if strings.Contains(r[2], "Android") || strings.Contains(r[2], "iOS") {
			return ""
		}
		if r[2] == "Chromium" || strings.HasPrefix(r[2], "Chromium ") {
			return "chromium"
		}
		if slices.Contains([]string{"Chrome", "Chrome Blink", "Chrome FreeType", "Chrome Media", "Chrome WebAudio"}, r[2]) {
			return "chrome"
		}
	case "Microsoft":
		if r[2] == "Edge" {
			return "edge"
		}
		if r[2] == "Windows" {
			return "windows"
		}
	case "Apple":
		if slices.Contains([]string{"macOS", "iOS and macOS", "iOS, iPadOS, and macOS", "iOS, macOS, watchOS"}, r[2]) {
			return "darwin"
		}
	}
	return ""
}

const rules = "qs.relationships/1"

func graph(s Sample, d catalog.Document, allow string) (Graph, error) {
	g := Graph{Nodes: map[string]Node{"tenant": {tenant, "Private workspace"}, "device": {asset, "This computer"}, "policy": {policy, "Local reads • one selected result per export"}}}
	var invalid error
	link := func(a, r, b string) {
		if invalid == nil {
			invalid = g.link(a, r, b)
		}
	}
	link("tenant", "OWNS", "device")
	link("tenant", "SETS", "policy")
	add := func(k string) {
		maker := makers[k]
		g.Nodes[k] = Node{dependency, labels[k]}
		g.Nodes[maker] = Node{supplier, labels[maker]}
		link(k, "PROVIDED_BY", maker)
	}
	if s.OS == "windows" || s.OS == "darwin" {
		add(s.OS)
		link("device", "USES", s.OS)
	}
	for _, r := range s.Items {
		id := "observed/" + r.ID
		g.Nodes[id] = Node{observation, r.State}
		g.Nodes["check/"+r.ID] = Node{control, labels[r.ID]}
		link(id, "OBSERVED_ON", "device")
		link(id, "MEASURES", "check/"+r.ID)
		link(id, "BOUND_BY", "policy")
		if names[r.ID] != "" && len(r.Versions) > 0 {
			add(r.ID)
			link("device", "USES", r.ID)
			add("chromium")
			link(r.ID, "DEPENDS_ON", "chromium")
		}
		if allow == r.ID && r.State != unknown && r.State != "partial" && (r.ID == "disk" || r.ID == "firewall" || r.ID == "updates" || names[r.ID] != "" && (r.State == "below" || r.State == "meets")) {
			g.Nodes["brief"] = Node{evidence, "Single result"}
			link("policy", "ALLOWS", "brief")
			link("brief", "CITES", id)
		}
	}
	for _, row := range d.Rows {
		k := relates(row)
		if k != "" && g.Nodes[k].Kind == dependency {
			g.Nodes[row[0]] = Node{advisory, row[1] + " " + row[2]}
			link(k, "REVIEW_FOR", row[0])
		}
	}
	return g, invalid
}

type Match struct {
	ID, Product, Date string
	Paths             [][]string
}

func matches(s Sample, d catalog.Document) []Match {
	g, e := graph(s, d, "")
	if e != nil {
		panic(e)
	} // only fixed internal edge types
	ids := map[string][][]string{}
	var visit func(string, []string)
	visit = func(k string, path []string) {
		if slices.Contains(path, k) || len(path) > 6 {
			return
		}
		path = append(slices.Clone(path), k)
		for _, id := range g.next(k, "REVIEW_FOR") {
			var p []string
			for _, n := range path {
				p = append(p, g.Nodes[n].Label)
			}
			ids[id] = append(ids[id], p)
		}
		for _, n := range g.next(k, "DEPENDS_ON") {
			visit(n, path)
		}
	}
	for _, k := range g.next("device", "USES") {
		visit(k, nil)
	}
	result := []Match{}
	for _, row := range d.Rows {
		if p := ids[row[0]]; len(p) > 0 {
			result = append(result, Match{row[0], g.Nodes[row[0]].Label, row[3], p})
		}
	}
	sort.SliceStable(result, func(i, j int) bool { return result[i].Date > result[j].Date })
	return result
}

type Event struct {
	At   int64
	Text string
}
type Workspace struct {
	Floors    map[string]string
	Sample    Sample
	History   []Event
	Feed      catalog.Document
	Refreshed int64
	Seed      []byte
}

func (w *Workspace) event(at int64, text string) {
	w.History = append([]Event{{at, text}}, w.History...)
	if len(w.History) > 64 {
		w.History = w.History[:64]
	}
}
func (w *Workspace) record(next Sample) {
	if w.Sample.At == 0 {
		w.event(next.At, "First device check saved. Future checks will show what changed.")
	} else {
		for _, n := range next.Items {
			for _, r := range w.Sample.Items {
				if r.ID != n.ID {
					continue
				}
				if n.State != r.State {
					w.event(next.At, labels[r.ID]+" changed from "+r.State+" to "+n.State+".")
				} else if !slices.Equal(n.Versions, r.Versions) {
					w.event(next.At, labels[r.ID]+" version changed. Recheck the update requirement.")
				}
			}
		}
	}
	w.Sample = next
}
func (w *Workspace) update(d catalog.Document, now time.Time) error {
	if !w.Feed.Accept(d, now) {
		return errors.New("feed expired, incomplete or inconsistent")
	}
	known := map[string]bool{}
	for _, m := range matches(w.Sample, w.Feed) {
		known[m.ID] = true
	}
	for _, m := range matches(w.Sample, d) {
		if !known[m.ID] {
			w.event(now.Unix(), m.ID+" added for "+m.Product+". Check the affected versions.")
		}
	}
	w.Feed = d
	w.Refreshed = now.Unix()
	return nil
}
