#!/usr/bin/env bash
# Activates the Telegram webhook of the deployed Worker: POST /telegram/webhook/set, then GET /telegram/webhook/info.
# The Worker registers <worker>/telegram/webhook (or --webhook-url) with Telegram together with TELEGRAM_WEBHOOK_SECRET.
#
#   pnpm webhook [worker-url] [--webhook-url <https url>] [--info]
#
# API_KEY comes from the shell or .env (read with grep, never sourced: .env holds secrets). It is sent to curl through
# stdin, so it never appears on a command line, and it is never printed. Works with the bash 3.2 that ships with macOS.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

DEFAULT_WORKER_URL="https://worddrip.tranquthien.workers.dev"

# shellcheck source=lib/ui.sh
. "$ROOT/scripts/lib/ui.sh"
trap 'ui_on_exit $?' EXIT

usage() {
  cat <<'USAGE'
Usage: pnpm webhook [worker-url] [--webhook-url <https url>] [--info]

  pnpm webhook                         register https://worddrip.tranquthien.workers.dev/telegram/webhook
  pnpm webhook https://other.dev       register https://other.dev/telegram/webhook
  pnpm webhook --webhook-url <url>     register that exact https URL instead
  pnpm webhook --info                  only show what Telegram has on file (changes nothing)

The Worker URL is the first argument, else WORKER_URL from the shell or .env, else the worddrip URL.
API_KEY comes from the shell or .env and must equal the Worker's API_KEY (the GitHub secret API_KEY).
Run it after the first deploy, whenever the Worker URL changes, and after changing TELEGRAM_WEBHOOK_SECRET.
USAGE
}

# from_env NAME: the shell's value, else the last NAME= line of .env, quotes stripped. Never prints anything else.
from_env() {
  local value=${!1:-}
  if [ -z "$value" ] && [ -f .env ]; then
    value=$(grep -E "^$1=" .env | tail -1 | cut -d= -f2- | sed -e "s/^[\"']//" -e "s/[\"']$//" || true)
  fi
  printf '%s' "$value"
}

# hint <status>: what a failed status usually means.
hint() {
  case "$1" in
    401) echo "the API_KEY in .env differs from the Worker's (GitHub secret API_KEY); make them the same and redeploy" ;;
    503) echo "TELEGRAM_BOT_TOKEN or TELEGRAM_WEBHOOK_SECRET is not set on the Worker" ;;
    422) echo "the webhook URL must be https" ;;
    502) echo "Telegram did not answer; try again" ;;
    000) echo "could not reach the Worker; check the URL and that it is deployed" ;;
    *) echo "unexpected status $1" ;;
  esac
}

# call <method> <url> [json body]: prints the response body, returns the HTTP status in $STATUS.
# The Authorization header goes through stdin (-H @-), so the key is never an argument.
STATUS=""
BODY_FILE=""
call() {
  local method=$1 url=$2 body=${3:-}
  local args=(-sS -o "$BODY_FILE" -w '%{http_code}' -X "$method" -H @- --max-time 20)
  [ -z "$body" ] || args+=(-H 'Content-Type: application/json' --data "$body")
  STATUS=$(printf 'Authorization: Bearer %s\n' "$API_KEY" | curl "${args[@]}" "$url" || echo 000)
  if command -v jq >/dev/null 2>&1 && jq . "$BODY_FILE" >/dev/null 2>&1; then
    jq . "$BODY_FILE" | sed 's/^/      /'
  else
    sed 's/^/      /' "$BODY_FILE"
    echo
  fi
}

main() {
  local worker="" webhook_url="" info_only=0
  while [ $# -gt 0 ]; do
    case "$1" in
      help|-h|--help) usage; exit 0 ;;
      --info) info_only=1 ;;
      --webhook-url)
        [ $# -ge 2 ] || { usage >&2; ui_fail "--webhook-url needs a URL" 2; }
        webhook_url=$2
        shift
        ;;
      -*) usage >&2; ui_fail "unknown option '$1'" 2 ;;
      *)
        [ -z "$worker" ] || { usage >&2; ui_fail "expected at most one Worker URL" 2; }
        worker=$1
        ;;
    esac
    shift
  done

  [ -n "$worker" ] || worker=$(from_env WORKER_URL)
  [ -n "$worker" ] || worker=$DEFAULT_WORKER_URL
  worker=${worker%/}
  [[ $worker =~ ^https?:// ]] || ui_fail "the Worker URL must start with https:// (got '$worker')" 2
  if [ -n "$webhook_url" ] && [[ ! $webhook_url =~ ^https:// ]]; then
    ui_fail "$(hint 422) (got '$webhook_url')" 2
  fi

  API_KEY=$(from_env API_KEY)
  [ -n "$API_KEY" ] || ui_fail "API_KEY is not set: add it to .env (the same value as the GitHub secret API_KEY)." 2

  BODY_FILE=$(mktemp)
  trap 'rm -f "$BODY_FILE"; ui_on_exit $?' EXIT

  if [ "$info_only" = 1 ]; then
    ui_plan 1 "🔗 Telegram webhook info"
  else
    ui_plan 2 "🔗 Activate the Telegram webhook"
    ui_step "Register the webhook"
    ui_info "Worker: $worker"
    ui_info "Webhook: ${webhook_url:-$worker/telegram/webhook}"
    local body='{}'
    [ -z "$webhook_url" ] || body=$(printf '{"url":"%s"}' "$webhook_url")
    call POST "$worker/telegram/webhook/set" "$body"
    [ "$STATUS" = 200 ] || ui_fail "POST /telegram/webhook/set answered $STATUS: $(hint "$STATUS")"
    ui_done "registered"
  fi

  ui_step "What Telegram has on file"
  call GET "$worker/telegram/webhook/info"
  [ "$STATUS" = 200 ] || ui_fail "GET /telegram/webhook/info answered $STATUS: $(hint "$STATUS")"
  if grep -q '"lastErrorMessage":null' "$BODY_FILE"; then
    ui_done "no delivery errors"
  else
    ui_warn "Telegram reports a delivery error (lastErrorMessage above)."
    ui_done
  fi
  ui_summary
}

main "$@"
