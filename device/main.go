// QuietSignal defaults to a one-time browser check. The explicit console subcommand starts the local service.
package main

import (
	"bufio"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var versionRE = regexp.MustCompile(`^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){3}$`)
var nonceRE = regexp.MustCompile(`^[a-f0-9]{32}$`)
var stampRE = regexp.MustCompile(`^[1-9][0-9]{9}$`)
var names = map[string]string{"chrome": "Google Chrome", "edge": "Microsoft Edge"}

type question struct {
	raw, app, minimum string
	issued            int64
}

func parse(token string, now int64) (question, error) {
	v := strings.Split(token, ":")
	if len(v) != 5 || v[0] != "QS1" || names[v[1]] == "" || !versionRE.MatchString(v[2]) || !stampRE.MatchString(v[3]) || !nonceRE.MatchString(v[4]) {
		return question{}, errors.New("invalid request. Copy the full request from Update desk")
	}
	issued, _ := strconv.ParseInt(v[3], 10, 64)
	if issued > now || now-issued >= 86400 {
		return question{}, errors.New("request expired or clock incorrect. Ask for a fresh request")
	}
	return question{token, v[1], v[2], issued}, nil
}

func compare(installed, minimum string) string {
	if !versionRE.MatchString(installed) || !versionRE.MatchString(minimum) {
		return "unknown"
	}
	left, right := strings.Split(installed, "."), strings.Split(minimum, ".")
	for i := range left {
		a, _ := strconv.Atoi(left[i])
		b, _ := strconv.Atoi(right[i])
		if a < b {
			return "below"
		}
		if a > b {
			return "meets"
		}
	}
	return "meets"
}

// Use the lowest readable version. An unreadable candidate prevents a positive result.
func assess(versions []string, min string) string {
	unknown := len(versions) == 0
	for _, v := range versions {
		switch compare(v, min) {
		case "below":
			return "below"
		case "unknown":
			unknown = true
		}
	}
	if unknown {
		return "unknown"
	}
	return "meets"
}

// A one-use signature detects edits. Compare the receipt code over a separate
// authenticated channel. A self-issued public key alone cannot identify a device.
func reply(q question, state string, at int64) (string, string, error) {
	if at < q.issued || at-q.issued >= 86400 {
		return "", "", errors.New("request outside its 24-hour window")
	}
	if state != "meets" && state != "below" && state != "unknown" {
		return "", "", errors.New("unrecognized outcome")
	}
	pub, key, e := ed25519.GenerateKey(rand.Reader)
	if e != nil {
		return "", "", e
	}
	enc := base64.RawURLEncoding.EncodeToString
	body := fmt.Sprintf("%s:%d:%s:%s", q.raw, at, state, enc(pub))
	token := body + ":" + enc(ed25519.Sign(key, []byte(body)))
	sum := sha256.Sum256([]byte(token))
	return token, fmt.Sprintf("%x", sum[:12]), nil
}

func run(in io.Reader, out io.Writer, read func(string) []string, clock func() time.Time) error {
	reader := bufio.NewReader(io.LimitReader(in, 1024))
	line := func() string { s, _ := reader.ReadString('\n'); return strings.TrimSpace(s) }
	fmt.Fprintln(out, "QuietSignal • local browser check\nPaste your one-time request and press Return.")
	q, err := parse(line(), clock().Unix())
	if err != nil {
		return err
	}
	fmt.Fprintf(out, "Check %s against minimum %s in standard install locations?\nNo browsing data or network calls. Type yes to read version metadata.\n", names[q.app], q.minimum)
	if line() != "yes" {
		return errors.New("canceled before reading version data")
	}
	state := assess(read(q.app), q.minimum)
	msg := map[string]string{"meets": "The versions read meet the minimum. Restart the browser to apply any pending update.", "below": "An older copy was found. Update and relaunch, then request a new check.", "unknown": "Could not establish a version. Check installation paths and permissions."}
	fmt.Fprintln(out, msg[state])
	fmt.Fprintln(out, "A reply includes the request, time, result and a single-use signing key's public part and signature. No device name or installed version. Type yes to create the reply locally.")
	if line() != "yes" {
		return errors.New("canceled without creating a reply")
	}
	token, code, err := reply(q, state, clock().Unix())
	if err != nil {
		return err
	}
	fmt.Fprintf(out, "Copy only this line into Update desk\n%s\nConfirm the following code separately with your reviewer over a trusted call\n%s\n", token, code)
	return nil
}

func main() {
	if len(os.Args) > 1 {
		if err := dispatch(os.Args[1:]); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	if err := run(os.Stdin, os.Stdout, readVersions, time.Now); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
