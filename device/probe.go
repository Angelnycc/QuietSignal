package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

type reading struct {
	ID, State string
	Versions  []string `json:",omitempty"`
}
type Sample struct {
	OS    string
	At    int64
	Items []reading
}

const (
	good    = "enabled"
	review  = "review"
	unknown = "unknown"
)

var macChecks = map[string][]string{
	"disk":     {"/usr/bin/fdesetup", "status"},
	"firewall": {"/usr/libexec/ApplicationFirewall/socketfilterfw", "--getglobalstate"},
	"updates":  {"/usr/sbin/softwareupdate", "--list", "--no-scan"},
}
var winChecks = map[string]string{
	"disk":     `$v=Get-BitLockerVolume -MountPoint $env:SystemDrive; if ($null -ne $v.ProtectionStatus -and $null -ne $v.VolumeStatus -and $v.ProtectionStatus -ne 'Unknown' -and $v.VolumeStatus -ne 'Unknown') {if ($v.ProtectionStatus -eq 'On' -and $v.VolumeStatus -eq 'FullyEncrypted') {'enabled'} else {'review'}}`,
	"firewall": `$p=@(Get-NetFirewallProfile -PolicyStore ActiveStore); if (($p.Name | Sort-Object) -join ',' -eq 'Domain,Private,Public'){if (@($p | Where-Object {$_.Enabled -eq 'False'}).Count -gt 0){'review'} elseif (@($p | Where-Object {$_.Enabled -eq 'True'}).Count -eq 3){'enabled'}}`,
	"updates":  `$q=(New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher(); $q.Online=$false; $r=$q.Search("IsInstalled=0 and IsHidden=0 and Type='Software'"); if ($r.ResultCode -eq 2) {if ($r.Updates.Count -gt 0) {'review'} else {'none-listed'}}`,
}

func query(id string) string {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		args, ok := macChecks[id]
		if !ok {
			return ""
		}
		cmd = exec.CommandContext(ctx, args[0], args[1:]...)
		cmd.Env = append(os.Environ(), "LC_ALL=C", "LANG=C")
	case "windows":
		code, ok := winChecks[id]
		base := os.Getenv("SystemRoot")
		if !ok || !localWindowsPath(base) {
			return ""
		}
		cmd = exec.CommandContext(ctx, filepath.Join(base, `System32\WindowsPowerShell\v1.0\powershell.exe`), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; `+code)
	default:
		return ""
	}
	b, e := cmd.Output()
	if e != nil || len(b) > 128*1024 {
		return ""
	}
	return strings.TrimSpace(string(b))
}

var available = regexp.MustCompile(`(?m)^\s*\* Label: [^\r\n]+`)

func parseState(system, id, s string) string {
	if system == "windows" {
		if s == review || s == "none-listed" && id == "updates" || s == good && (id == "disk" || id == "firewall") {
			return s
		}
		return unknown
	}
	if system != "darwin" {
		return unknown
	}
	switch id {
	case "disk":
		if s == "FileVault is On." {
			return good
		}
		if s == "FileVault is Off." {
			return review
		}
	case "firewall":
		switch s {
		case "Firewall is enabled. (State = 1)", "Firewall is set to block all non-essential incoming connections. (State = 2)":
			return good
		case "Firewall is disabled. (State = 0)":
			return review
		}
	case "updates":
		if available.MatchString(s) {
			return review
		}
		if s == "No new software available." || s == "Software Update Tool\n\nFinding available software\nNo new software available." {
			return "none-listed"
		}
	}
	return unknown
}
func collect(osName string, check func(string) string, inventory func(string) []string, now time.Time) Sample {
	sample := Sample{OS: osName, At: now.Unix()}
	for _, id := range []string{"disk", "firewall", "updates"} {
		sample.Items = append(sample.Items, reading{id, parseState(osName, id, check(id)), nil})
	}
	for _, id := range []string{"chrome", "edge"} {
		r := reading{ID: id, State: unknown}
		versions := inventory(id)
		for _, v := range versions {
			if versionRE.MatchString(v) {
				r.Versions = append(r.Versions, v)
			}
		}
		if len(r.Versions) > 0 {
			r.State = "found"
			if len(r.Versions) != len(versions) {
				r.State = "partial"
			}
		}
		sample.Items = append(sample.Items, r)
	}
	return sample
}
func scan() Sample { return collect(runtime.GOOS, query, readVersions, time.Now()) }
