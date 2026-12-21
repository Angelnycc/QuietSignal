#!/bin/bash
# One simulation. No deployment, access request, broadcast or key handling.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
export GOWORK=off
case "${1:-supplier}" in
 supplier) item=supplier; line='QuietSignal supplier check' ;;
 monitor) item=monitor; line='QuietSignal website check' ;;
 *) echo "Choose supplier or monitor" >&2; exit 1 ;;
esac
cre version
go version
cmp ../device/catalog/catalog.go catalog/catalog.go
go mod download
go mod verify
go mod tidy -diff
go vet ./...
go test -count=1 ./...
out=$(mktemp -d "${TMPDIR:-/tmp}/qs-verify.XXXXXXXX")
trap 'rm -rf "$out"' EXIT
cre workflow build "./$item" --target staging-settings --output "$out/workflow.wasm"
if ! cre whoami >/dev/null; then
 echo 'Sign in on this computer with cre login. Check cre whoami and rerun this command.' >&2
 exit 1
fi
cre workflow simulate "./$item" --target staging-settings --non-interactive --trigger-index 0 2>&1 | tee "$out/log"
grep -Fq "$line" "$out/log" || { echo 'Missing workflow log. Simulation is unconfirmed.' >&2; exit 1; }
if grep -Fq 'failed RPC health check' "$out/log"; then echo 'Check the Sepolia connection before relying on the simulation.' >&2; exit 1; fi
echo 'One local simulation completed. No schedule was activated.'
