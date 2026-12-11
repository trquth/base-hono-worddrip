#!/usr/bin/env bash
# Starts the "Push Apps Script" workflow (.github/workflows/gas.yml) on main, which pushes gas/ to Google Apps Script
# with package.json's version written into Code.gs. The workflow pushes what is on origin/main, so local changes to
# gas/ must be committed and pushed first. Needs the GitHub CLI (gh), logged in.
#
#   pnpm gas:push [--watch]
#
# Works with the bash 3.2 that ships with macOS.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

WORKFLOW="gas.yml"
BRANCH="main"
REMOTE="origin"

# shellcheck source=lib/ui.sh
. "$ROOT/scripts/lib/ui.sh"
trap 'ui_on_exit $?' EXIT

usage() {
  cat <<'USAGE'
Usage: pnpm gas:push [--watch]

Runs the GitHub Actions workflow "Push Apps Script" on main: it writes package.json's version into gas/Code.gs
and pushes Code.gs and appsscript.json to the Apps Script project (secret CLASPRC_JSON, variable GAS_SCRIPT_ID).

  --watch   follow the run until it finishes

The workflow pushes origin/main, so commit and push your gas/ changes first.
USAGE
}

main() {
  local watch=0
  for a in "$@"; do
    case "$a" in
      help|-h|--help) usage; exit 0 ;;
      --watch) watch=1 ;;
      *) usage >&2; ui_fail "unknown option '$a'" 2 ;;
    esac
  done

  ui_plan 2 "📤 Push Apps Script"
  ui_step "Checks"
  command -v gh >/dev/null 2>&1 || ui_fail "the GitHub CLI is not installed: brew install gh, then gh auth login" 2
  gh auth status >/dev/null 2>&1 || ui_fail "the GitHub CLI is not logged in: run gh auth login" 2
  ui_ok "gh is logged in"

  local version
  version=$(node -p "require('./package.json').version")
  ui_info "version $version (package.json) will be written into Code.gs"

  # The workflow pushes origin/main: warn when local gas/ or the version differ from it.
  if git fetch --quiet "$REMOTE" "$BRANCH" 2>/dev/null; then
    if ! git diff --quiet "$REMOTE/$BRANCH" -- gas package.json; then
      ui_warn "gas/ or package.json differ from $REMOTE/$BRANCH (uncommitted or unpushed); the workflow pushes $REMOTE/$BRANCH."
    else
      ui_ok "gas/ matches $REMOTE/$BRANCH"
    fi
  else
    ui_warn "could not fetch $REMOTE; skipping the comparison with $REMOTE/$BRANCH"
  fi
  ui_done

  ui_step "Start the workflow"
  ui_run gh workflow run "$WORKFLOW" --ref "$BRANCH" || ui_fail "gh workflow run failed (is $WORKFLOW on $REMOTE/$BRANCH?)"
  ui_ok "started $WORKFLOW on $BRANCH"
  ui_done
  ui_summary

  echo
  echo "Runs: gh run list --workflow $WORKFLOW --limit 3"
  if [ "$watch" = 1 ]; then
    # The new run takes a moment to appear.
    sleep 5
    local id
    id=$(gh run list --workflow "$WORKFLOW" --branch "$BRANCH" --limit 1 --json databaseId --jq '.[0].databaseId')
    [ -n "$id" ] && gh run watch "$id" --exit-status
  fi
}

main "$@"
