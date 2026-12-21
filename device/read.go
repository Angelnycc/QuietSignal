package main

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// The request can select an application, never an executable or file path.
func readVersions(app string) []string {
	if names[app] == "" {
		return nil
	}
	var paths []string
	switch runtime.GOOS {
	case "darwin":
		tail := filepath.Join("Applications", names[app]+".app", "Contents", "Info.plist")
		paths = append(paths, "/"+tail)
		home, e := os.UserHomeDir()
		if e != nil || !filepath.IsAbs(home) {
			return nil
		}
		paths = append(paths, filepath.Join(home, tail))
	case "windows":
		tail := "Google\\Chrome\\Application\\chrome.exe"
		if app == "edge" {
			tail = "Microsoft\\Edge\\Application\\msedge.exe"
		}
		for _, n := range []string{"ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"} {
			if base := os.Getenv(n); localWindowsPath(base) {
				paths = append(paths, filepath.Join(base, tail))
			} else if n != "ProgramFiles(x86)" {
				return nil
			}
		}
	default:
		return nil
	}
	var out []string
	for _, p := range paths {
		info, e := os.Lstat(p)
		if errors.Is(e, os.ErrNotExist) {
			continue
		}
		if e != nil || !info.Mode().IsRegular() {
			out = append(out, "")
			continue
		}
		out = append(out, readMetadata(p))
	}
	return out
}
func localWindowsPath(p string) bool {
	return len(p) >= 3 && filepath.IsAbs(p) && p[1] == ':' && !strings.HasPrefix(p, `\\`)
}
func readMetadata(p string) string {
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
	defer cancel()
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.CommandContext(ctx, "/usr/bin/plutil", "-extract", "CFBundleShortVersionString", "raw", "-o", "-", p)
	case "windows":
		root := os.Getenv("SystemRoot")
		if !localWindowsPath(root) {
			return ""
		}
		// No shell interpolation. A fixed expression reads local file properties.
		cmd = exec.CommandContext(ctx, filepath.Join(root, `System32\WindowsPowerShell\v1.0\powershell.exe`), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", `[System.Diagnostics.FileVersionInfo]::GetVersionInfo($env:QS_BROWSER_PATH).ProductVersion`)
		cmd.Env = append(os.Environ(), "QS_BROWSER_PATH="+p)
	default:
		return ""
	}
	b, e := cmd.Output()
	if e != nil || len(b) > 64 {
		return ""
	}
	return strings.TrimSpace(string(b))
}
