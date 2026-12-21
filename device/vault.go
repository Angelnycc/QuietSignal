package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/ed25519"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"quietsignal/device/catalog"
	"regexp"
	"strings"
	"time"
)

var denied = errors.New("access denied")
var slug = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,31}$`)
var enc = base64.RawURLEncoding

func entropy(n int) []byte {
	b := make([]byte, n)
	if _, e := rand.Read(b); e != nil {
		panic("random source unavailable")
	}
	return b
}

type Vault struct {
	path, id  string
	salt, key []byte
	state     Workspace
	revision  [32]byte
}

func localFile(path string, limit int64) ([]byte, error) {
	info, e := os.Lstat(path)
	if e != nil || !info.Mode().IsRegular() || info.Size() > limit {
		return nil, denied
	}
	f, e := os.Open(path)
	if e != nil {
		return nil, denied
	}
	defer f.Close()
	b, e := io.ReadAll(io.LimitReader(f, limit+1))
	if e != nil || int64(len(b)) > limit {
		return nil, denied
	}
	return b, nil
}
func openVault(dir, id, pass string, create bool) (*Vault, error) {
	if !slug.MatchString(id) || len([]rune(strings.TrimSpace(pass))) < 14 || len(pass) > 512 {
		return nil, denied
	}
	v := &Vault{id: id, path: filepath.Join(dir, "qs-"+id+".vault"), salt: entropy(16)}
	var raw []byte
	if !create {
		var e error
		raw, e = localFile(v.path, 12<<20)
		if e != nil || len(raw) < 16+28 {
			return nil, denied
		}
		v.salt = raw[:16]
		v.revision = sha256.Sum256(raw)
	}
	k, e := pbkdf2.Key(sha256.New, pass, append([]byte("quietsignal/v1/"+id+"/"), v.salt...), 600000, 32)
	if e != nil {
		return nil, denied
	}
	v.key = k
	if create {
		v.state = Workspace{Seed: entropy(ed25519.SeedSize), Feed: baseline}
		if e := v.save(true); e != nil {
			return nil, denied
		}
	} else {
		p, e := v.box().Open(nil, nil, raw[16:], []byte("quietsignal/v1/"+id))
		if e != nil {
			return nil, denied
		}
		defer clear(p)
		if json.Unmarshal(p, &v.state) != nil || len(v.state.Seed) != 32 {
			return nil, denied
		}
	}
	return v, nil
}
func (v *Vault) box() cipher.AEAD {
	a, e := aes.NewCipher(v.key)
	if e != nil {
		panic("invalid key")
	}
	c, e := cipher.NewGCMWithRandomNonce(a)
	if e != nil {
		panic("invalid cipher")
	}
	return c
}
func (v *Vault) save(create bool) error {
	p, e := json.Marshal(v.state)
	if e != nil {
		return e
	}
	defer clear(p)
	sealed := v.box().Seal(nil, nil, p, []byte("quietsignal/v1/"+v.id))
	data := append(append([]byte(nil), v.salt...), sealed...)
	f, e := os.CreateTemp(filepath.Dir(v.path), ".qs-")
	if e != nil {
		return e
	}
	defer os.Remove(f.Name())
	if _, e = f.Write(data); e == nil {
		e = f.Sync()
	}
	closeErr := f.Close()
	if e != nil || closeErr != nil {
		return denied
	}
	if create {
		e = os.Link(f.Name(), v.path)
	} else {
		raw, readErr := localFile(v.path, 12<<20)
		if readErr != nil || v.revision != sha256.Sum256(raw) {
			return denied
		}
		e = os.Rename(f.Name(), v.path)
	}
	if e == nil {
		v.revision = sha256.Sum256(data)
	}
	return e
}
func (v *Vault) forget() { clear(v.key); clear(v.state.Seed); *v = Vault{} }

type Claim struct {
	Purpose, Control, Result, Challenge, Minimum string
	Observed, Issued, Expires                    int64
}
type Proof struct{ Message, Signature string }

func (v *Vault) pin() string {
	return hex.EncodeToString(ed25519.NewKeyFromSeed(v.state.Seed).Public().(ed25519.PublicKey))
}
func validClaim(c Claim, now int64) bool {
	if c.Purpose != rules+"/local-result" || !nonceRE.MatchString(c.Challenge) || c.Observed <= 0 || c.Issued < c.Observed || c.Issued > now || c.Expires != c.Observed+900 || now >= c.Expires {
		return false
	}
	if names[c.Control] != "" {
		return versionRE.MatchString(c.Minimum) && (c.Result == "meets" || c.Result == "below")
	}
	if c.Minimum != "" {
		return false
	}
	switch c.Control {
	case "disk", "firewall":
		return c.Result == review || c.Result == good
	case "updates":
		return c.Result == review || c.Result == "none-listed"
	}
	return false
}
func (v *Vault) sign(item, challenge string, now time.Time) (Proof, error) {
	s := v.state.Sample
	floor := ""
	if names[item] != "" {
		floor = v.state.Floors[item]
		s.Items = append([]reading(nil), s.Items...)
		for i, r := range s.Items {
			if r.ID == item && r.State == "found" {
				s.Items[i].State = assess(r.Versions, floor)
			}
		}
	}
	g, e := graph(s, catalog.Document{}, item)
	if e != nil || len(g.next("policy", "ALLOWS")) != 1 {
		return Proof{}, denied
	}
	ids := g.next("brief", "CITES")
	if len(ids) != 1 || ids[0] != "observed/"+item {
		return Proof{}, denied
	}
	c := Claim{rules + "/local-result", item, g.Nodes[ids[0]].Label, challenge, floor, s.At, now.Unix(), s.At + 900}
	if !validClaim(c, now.Unix()) {
		return Proof{}, denied
	}
	b, _ := json.Marshal(c)
	key := ed25519.NewKeyFromSeed(v.state.Seed)
	defer clear(key)
	return Proof{enc.EncodeToString(b), enc.EncodeToString(ed25519.Sign(key, b))}, nil
}
func verify(p Proof, pin, challenge string, now int64) (Claim, error) {
	pub, e := hex.DecodeString(pin)
	if e != nil || len(pub) != ed25519.PublicKeySize {
		return Claim{}, denied
	}
	b, e := enc.Strict().DecodeString(p.Message)
	if e != nil || len(b) > 1024 {
		return Claim{}, denied
	}
	sig, e := enc.Strict().DecodeString(p.Signature)
	if e != nil || !ed25519.Verify(pub, b, sig) {
		return Claim{}, denied
	}
	var c Claim
	if json.Unmarshal(b, &c) != nil || c.Challenge != challenge || !validClaim(c, now) {
		return Claim{}, denied
	}
	canonical, _ := json.Marshal(c)
	if string(canonical) != string(b) {
		return Claim{}, denied
	}
	return c, nil
}
