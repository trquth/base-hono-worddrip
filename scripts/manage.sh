#!/usr/bin/env bash
# Project menu: one place for the everyday commands. It only calls the existing pnpm scripts and
# scripts/release.sh, so their own checks and confirmations still apply.
#
#   pnpm manage            interactive menu
#   pnpm manage <action>   run one action directly (e.g. pnpm manage check); pnpm manage help lists them
#
# Works with the bash 3.2 that ships with macOS.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# The dev server picks its own port (5173 or the next free one); it prints the URL when it starts.
DEFAULT_URL="${MANAGE_URL:-http://localhost:5173}"

if [ -t 1 ]; then
  B=$'\033[1m' DIM=$'\033[2m' RED=$'\033[31m' GRN=$'\033[32m' YEL=$'\033[33m' CYN=$'\033[36m' R=$'\033[0m'
else
  B='' DIM='' RED='' GRN='' YEL='' CYN='' R=''
fi

# shellcheck source=lib/ui.sh
. "$ROOT/scripts/lib/ui.sh"

say() { printf '%s\n' "$*"; }
header() { printf '\n%s==> %s%s\n' "$B$CYN" "$1" "$R"; }
warn() { printf '%s%s%s\n' "$YEL" "$1" "$R"; }

# prompt VAR "Question" [default]: reads a line into VAR.
prompt() {
  local __var=$1 __q=$2 __def=${3:-} __ans
  if [ -n "$__def" ]; then printf '%s [%s]: ' "$__q" "$__def"; else printf '%s: ' "$__q"; fi
  read -r __ans || __ans=""
  [ -z "$__ans" ] && __ans=$__def
  eval "$__var=\$__ans"
}

# run <cmd...>: runs a command (scripts/release.sh prints its own steps). Never exits the menu.
run() {
  printf '%s$ %s%s\n' "$DIM" "$*" "$R"
  if "$@"; then
    printf '✅ %sdone%s\n' "$GRN" "$R"
  else
    printf '❌ %sfailed (exit %s)%s\n' "$RED" "$?" "$R"
    return 1
  fi
}

# task "Title" <steps>: starts a numbered plan for one menu action.
task() { ui_plan "$2" "$1"; }

# tstep "Name" <cmd...>: one numbered step that runs a command; marks it failed (without exiting) on error.
tstep() {
  local name=$1; shift
  ui_step "$name"
  if ui_run "$@"; then ui_done; else ui_mark_fail; return 1; fi
}

# finish: summary for multi-step actions; returns non-zero when a step failed.
finish() {
  local rc=$1
  [ "$UI_TOTAL" -gt 1 ] && ui_summary
  return "$rc"
}

open_url() {
  if command -v open >/dev/null 2>&1; then open "$1"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$1" >/dev/null 2>&1
  else say "Open $1 in your browser."; fi
}

# Current base for a release: the higher of package.json's version and the last v* tag (same rule as release.sh).
release_base() {
  local last pkg
  last=$( { git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' || true; } |
    sort -t. -k1,1n -k2,2n -k3,3n | tail -1)
  pkg=$(node -p "require('./package.json').version" 2>/dev/null || true)
  [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || pkg=""
  printf '%s\n%s\n0.0.0\n' "$last" "$pkg" | grep -E '^[0-9]' | sort -t. -k1,1n -k2,2n -k3,3n | tail -1
}

# "patch → 1.1.1 · minor → 1.2.0 · major → 2.0.0" from the current base. (Local tags only; release.sh
# re-resolves after fetching, so a tag that exists only on GitHub is still accounted for.)
release_choices() {
  release_base | awk -F. '{ printf "now %s · patch → %d.%d.%d · minor → %d.%d.0 · major → %d.0.0", $0, $1, $2, $3 + 1, $1, $2 + 1, $1 + 1 }'
}

# What Enter does at the prompt: the same rule as plain `pnpm release`. `current` releases package.json's
# version when it is ahead of the last release tag (or nothing was released yet), otherwise `patch`.
release_default() {
  local last pkg
  last=$( { git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' || true; } |
    sort -t. -k1,1n -k2,2n -k3,3n | tail -1)
  pkg=$(node -p "require('./package.json').version" 2>/dev/null || true)
  if [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] &&
    { [ -z "$last" ] || [ "$(printf '%s\n%s\n' "$pkg" "$last" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" = "$pkg" ] && [ "$pkg" != "$last" ]; }; then
    echo current
  else
    echo patch
  fi
}

# ask_release VAR: "Version or bump" prompt. Enter takes the default from release_default, and the tag it
# would create is shown first, so there is no surprise about what gets pushed.
ask_release() {
  local def base
  def=$(release_default)
  base=$(release_base)
  ui_info "$(release_choices)"
  if [ "$def" = current ]; then ui_info "Enter = current: releases package.json's version → tag v$base"
  else ui_info "Enter = patch: tag v$(printf '%s' "$base" | awk -F. '{ printf "%d.%d.%d", $1, $2, $3 + 1 }')"; fi
  prompt "$1" "Version (x.y.z) or bump (current | patch | minor | major)" "$def"
}

# ---- actions -----------------------------------------------------------------------------------

a_dev()       { header "Start the dev server (Ctrl+C to stop; it prints its URL)"; pnpm start:dev; }
a_docs()      { header "Open Swagger UI"; local url; prompt url "Base URL" "$DEFAULT_URL"; open_url "${url%/}/docs"; say "Needs the dev server running (action: dev) and SWAGGER_ENABLED=true."; }
a_typecheck() { task "🔎 Type check" 1; tstep "Type check (cf workers types + tsc)" pnpm typecheck; }
a_build()     { task "🏗  Build" 1; tstep "Build (cf build)" pnpm build; }
a_test()      { task "🧪 Tests" 1; tstep "Tests (vitest)" pnpm test; }
a_install()   { task "📦 Install dependencies" 1; tstep "pnpm install --frozen-lockfile (lockfile must not change)" pnpm install --frozen-lockfile; }
a_key()       { header "New API_KEY (printed only; nothing is written)"; pnpm -s generate:key; say "Paste it into .env, the Worker secret and the GitHub secret."; }
a_check() {
  task "✅ Type check + test + build (what CI and releases run)" 3
  local rc=0
  tstep "Type check" pnpm typecheck && tstep "Tests" pnpm test && tstep "Build" pnpm build || rc=1
  finish "$rc"
}

a_env() {
  task "🔐 Environment status (values are never shown)" 1
  ui_step "Read .env and the shell"
  local key value req missing=0
  for key in API_KEY TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID TELEGRAM_WEBHOOK_SECRET NOTIFY_API_KEY SUPABASE_URL SUPABASE_API_KEY GEMINI_API_KEY \
    SWAGGER_ENABLED SWAGGER_USER SWAGGER_PASSWORD CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID GAS_SCRIPT_ID CLASPRC_JSON WORKER_URL; do
    value=${!key:-}
    if [ -z "$value" ] && [ -f .env ]; then
      value=$(grep -E "^${key}=" .env | tail -1 | cut -d= -f2- || true)
    fi
    case "$key" in
      API_KEY) req="${RED}required${R}" ;;
      TELEGRAM_*) req="${DIM}Telegram${R}" ;;
      NOTIFY_API_KEY) req="${DIM}sending through buzz${R}" ;;
      SUPABASE_*) req="${DIM}Supabase${R}" ;;
      GEMINI_*) req="${DIM}AI examples (or disabled)${R}" ;;
      CLOUDFLARE_*) req="${DIM}local deploy${R}" ;;
      GAS_SCRIPT_ID|CLASPRC_JSON) req="${DIM}Apps Script push${R}" ;;
      WORKER_URL) req="${DIM}webhook script, Apps Script push${R}" ;;
      *) req="${DIM}Swagger docs${R}" ;;
    esac
    if [ -n "$value" ]; then printf '  ✅ %-24s set\n' "$key"
    else printf '  🔸 %-24s missing  (%s)\n' "$key" "$req"; missing=$((missing + 1)); fi
  done
  [ -f .env ] || ui_warn "No .env file. Create one: cp .env.example .env"
  ui_done "checked ($missing not set)"
}

a_health() {
  task "🩺 Health check" 1
  local url
  prompt url "Base URL" "$DEFAULT_URL"
  tstep "GET ${url%/}/health" curl -fsS -w '\n' "${url%/}/health"
}

a_release_dry() {
  header "Rehearse a release (changes nothing: no commit, no tag, nothing pushed, no deploy)"
  local v
  ask_release v
  run bash scripts/release.sh "$v" --dry-run
}
a_release() {
  header "Release = DEPLOY TO PRODUCTION"
  warn "Bumps package.json if needed, commits, tags v<version> and PUSHES the tag to GitHub: that starts the deploy."
  warn "Your git must be able to push to origin (SSH key or credentials). release.sh asks y/N before it pushes."
  local v
  ask_release v
  run bash scripts/release.sh "$v"
}
a_webhook() {
  header "Activate the Telegram webhook (registers <worker>/telegram/webhook with Telegram)"
  local url
  prompt url "Worker URL" "$(grep -E '^WORKER_URL=' .env 2>/dev/null | tail -1 | cut -d= -f2- || true)"
  if [ -n "$url" ]; then run bash scripts/set-webhook.sh "$url"; else run bash scripts/set-webhook.sh; fi
}
a_gas_push() {
  header "Push the Apps Script (runs the GitHub workflow gas.yml on main)"
  run bash scripts/push-gas.sh --watch
}

# ---- menu --------------------------------------------------------------------------------------

# key|action|label|section. The order here is the menu order.
ITEMS="
dev|a_dev|🚀 Start dev server|💻 Develop
docs|a_docs|📖 Open Swagger UI|💻 Develop
health|a_health|🩺 Health check (local or deployed URL)|💻 Develop
env|a_env|🔐 Show environment status|💻 Develop
key|a_key|🔑 Generate an API_KEY|💻 Develop
check|a_check|✅ Type check + test + build|🧰 Quality
typecheck|a_typecheck|🔎 Type check|🧰 Quality
test|a_test|🧪 Tests|🧰 Quality
build|a_build|🏗  Build|🧰 Quality
install|a_install|📦 Install dependencies|🧰 Quality
release-dry|a_release_dry|🎭 Rehearse a release (dry run)|🏷  Release
release|a_release|🚢 Release + deploy to production|🏷  Release
webhook|a_webhook|🔗 Activate the Telegram webhook|🏷  Release
gas|a_gas_push|📤 Push the Apps Script (gas/)|🏷  Release
"

items() { printf '%s\n' "$ITEMS" | grep -v '^$'; }

print_menu() {
  printf '\n%s📚 Base Hono Worddrip · project menu%s  %s(%s)%s\n' "$B" "$R" "$DIM" "$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'no git')" "$R"
  local n=0 section="" key action label sec
  while IFS='|' read -r key action label sec; do
    n=$((n + 1))
    if [ "$sec" != "$section" ]; then section=$sec; printf '\n %s%s%s\n' "$B" "$section" "$R"; fi
    case "$key" in release) label="${RED}${label}${R}" ;; esac
    printf '  %2d) %-13s %s\n' "$n" "$key" "$label"
  done <<EOF
$(items)
EOF
  printf '\n   q) 👋 quit\n'
}

# resolve <number|key>: prints the action function name, or nothing.
resolve() {
  local want=$1 n=0 key action label sec
  while IFS='|' read -r key action label sec; do
    n=$((n + 1))
    if [ "$want" = "$n" ] || [ "$want" = "$key" ]; then echo "$action"; return 0; fi
  done <<EOF
$(items)
EOF
  return 1
}

list_actions() {
  say "Usage: pnpm manage [action]"
  say ""
  local key action label sec
  while IFS='|' read -r key action label sec; do printf '  %-13s %s\n' "$key" "$label"; done <<EOF
$(items)
EOF
}

main() {
  if [ $# -gt 0 ]; then
    case "$1" in help|-h|--help) list_actions; exit 0 ;; esac
    local fn
    fn=$(resolve "$1") || { list_actions >&2; echo "unknown action '$1'" >&2; exit 2; }
    "$fn"
    exit $?
  fi

  local choice fn
  while true; do
    print_menu
    printf '\nChoose: '
    read -r choice || { echo; exit 0; }
    case "$choice" in
      q|Q|quit|exit) exit 0 ;;
      "") continue ;;
    esac
    if fn=$(resolve "$choice"); then
      "$fn" || true
      printf '\n%sPress Enter to return to the menu…%s' "$DIM" "$R"
      read -r _ || exit 0
    else
      warn "No option '$choice'."
    fi
  done
}

main "$@"
