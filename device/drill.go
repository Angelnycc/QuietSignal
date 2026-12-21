package main

// Synthetic-only evaluation. No network listener, real enrollment, roster upload
// or conversion from the device workspace is provided.
import (
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

type member struct {
	Org      string
	Key      ed25519.PublicKey
	MayShare bool
}
type rule struct {
	Audience, Topic, Epoch string
	Until                  int64
	Members                []member
}
type vote struct {
	Audience, Topic, Epoch, Nonce string
	At                            int64
	Sequence                      bool
}
type signedVote struct {
	Body      vote
	Signature []byte
}

func signVote(v vote, k ed25519.PrivateKey) signedVote {
	b, _ := json.Marshal(v)
	return signedVote{v, ed25519.Sign(k, b)}
}

// Re-evaluate grants and revocation on every decision. One contribution per
// organization. Duplicate key assignments invalidate the entire exercise.
func release(r rule, votes []signedVote, now int64) bool {
	if r.Until <= now || r.Audience != "exercise-reviewers" || r.Topic != "fictional-login-alert" || r.Epoch == "" || len(r.Members) > 32 || len(votes) > 128 {
		return false
	}
	keys := map[string]bool{}
	for _, m := range r.Members {
		if m.Org == "" || len(m.Key) != 32 || keys[string(m.Key)] {
			return false
		}
		keys[string(m.Key)] = true
	}
	unique := map[string]bool{}
	for _, sv := range votes {
		v := sv.Body
		if v.At <= now-1800 || v.At > now || !nonceRE.MatchString(v.Nonce) || v.Audience != r.Audience || v.Topic != r.Topic || v.Epoch != r.Epoch {
			continue
		}
		b, _ := json.Marshal(v)
		for _, m := range r.Members {
			if m.MayShare && ed25519.Verify(m.Key, b, sv.Signature) {
				unique[m.Org] = unique[m.Org] || v.Sequence
				break
			}
		}
	}
	full := 0
	for _, has := range unique {
		if has {
			full++
		}
	}
	return len(unique) >= 3 && full >= 2
}
func exercise(now int64) (rule, []signedVote) {
	r := rule{"exercise-reviewers", "fictional-login-alert", "practice-1", now + 3600, nil}
	var votes []signedVote
	for i := 0; i < 3; i++ {
		pub, k, _ := ed25519.GenerateKey(nil)
		r.Members = append(r.Members, member{fmt.Sprintf("exercise-%d", i), pub, true})
		votes = append(votes, signVote(vote{r.Audience, r.Topic, r.Epoch, fmt.Sprintf("%x", entropy(16)), now - 10, i < 2}, k))
	}
	return r, votes
}
func drill() error {
	now := time.Now().Unix()
	r, v := exercise(now)
	if !release(r, v, now) || release(r, v[:2], now) || release(r, append(v[:2:2], v[0]), now) || release(r, v, now+1800) {
		return errors.New("exercise failed")
	}
	r.Members[0].MayShare = false
	if release(r, v, now) {
		return errors.New("revocation failed")
	}
	fmt.Println("Practice only • three approved organizations, two with the sequence, allowed a brief. Two organizations, replay, expired votes and revoked access all withheld it. No sharing enabled.")
	return nil
}
