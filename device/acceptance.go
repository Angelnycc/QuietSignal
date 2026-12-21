package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"strings"
)

// A guided, human cross-check. An unavailable setting never earns a pass.
func confirmNative(in io.Reader, out io.Writer, system, arch string, read func() Sample) error {
	if system != "darwin" && system != "windows" {
		return errors.New("native verification needs a Mac or Windows PC")
	}
	fmt.Fprintf(out, "QuietSignal • %s / %s • read-only device comparison\n", labels[system], arch)
	fmt.Fprintln(out, "On an authorized test computer, compare each result with its system settings or the app's About page. Installed versions will appear here. No report is sent or saved.")
	fmt.Fprintln(out, "Type yes to start, or press Return to cancel.")
	reader := bufio.NewScanner(in)
	ask := func() string {
		if !reader.Scan() {
			return ""
		}
		return strings.TrimSpace(strings.ToLower(reader.Text()))
	}
	if ask() != "yes" {
		return errors.New("canceled before checking")
	}
	s := read()
	if s.OS != system || len(s.Items) != 5 {
		return errors.New("unexpected sample")
	}
	goodCount, mismatch, missing := 0, 0, 0
	for _, r := range s.Items {
		fmt.Fprintf(out, "\n%s • %s %s\n", labels[r.ID], r.State, strings.Join(r.Versions, ", "))
		if r.State == unknown || r.State == "partial" {
			missing++
			fmt.Fprintln(out, "Incomplete result. Record the gap and compare manually.")
			continue
		}
		switch r.ID {
		case "disk":
			fmt.Fprintln(out, "Compare FileVault or the system drive's BitLocker settings. Review means protection was off or incomplete.")
		case "firewall":
			fmt.Fprintln(out, "Compare the Mac application firewall or all three Windows profiles. Review means at least one was off.")
		case "updates":
			fmt.Fprintln(out, "Compare the cached software update listing. Review means pending updates. A fresh search may differ.")
		default:
			fmt.Fprintln(out, "Compare every listed version to the corresponding installed stable browser.")
		}
		fmt.Fprintln(out, "Does this agree? Enter yes, no or skip.")
		switch ask() {
		case "yes":
			goodCount++
		case "no":
			mismatch++
		default:
			missing++
		}
	}
	fmt.Fprintf(out, "\nManual comparison • %d agreed • %d disagreed • %d incomplete\n", goodCount, mismatch, missing)
	if goodCount != 5 {
		return errors.New("comparison incomplete or inconsistent. Do not count this device as fully validated")
	}
	fmt.Fprintln(out, "The operator confirmed all five readings on this computer. Other devices still need independent checks.")
	return nil
}
