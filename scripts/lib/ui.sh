# shellcheck shell=bash
# Step-by-step progress output shared by scripts/*.sh. Source it; bash 3.2 compatible (macOS default).
#
#   ui_plan 4 "Release v1.2.0"   # how many steps, and a title
#   ui_step "Checks"             # [1/4] 🟩🟩🟩⬜⬜⬜⬜⬜⬜⬜  Checks
#   ui_ok "on main"              #   ✅ on main        (a passed check inside the step)
#   ui_info / ui_warn "text"     #   🔹 text / ⚠️  text
#   ui_run pnpm build            #   ⏳ pnpm build … ✅ 12s   (runs a command, times it)
#   ui_done ["note"]             # ✅ step finished (with its duration)
#   ui_skip "reason"             # ⏩ step skipped
#   ui_fail "message"            # ❌ step failed, prints the summary, then "error: message"
#
# Emoji are single code points that render two columns wide, so the summary stays aligned
# (⚠️ carries a variation selector and is only used in free text, never in the table).
#   ui_summary                   # table of every step with its status and time
#
# A step left open when the script exits non-zero is marked failed and the summary is printed (EXIT trap).

if [ -t 1 ]; then
  UI_B=$'\033[1m' UI_DIM=$'\033[2m' UI_RED=$'\033[31m' UI_GRN=$'\033[32m' UI_YEL=$'\033[33m' UI_CYN=$'\033[36m' UI_R=$'\033[0m'
else
  UI_B='' UI_DIM='' UI_RED='' UI_GRN='' UI_YEL='' UI_CYN='' UI_R=''
fi

UI_TOTAL=0
UI_N=0
UI_OPEN=0          # 1 while a step is running
UI_STEP_START=0
UI_START=$SECONDS
UI_SUMMARY_SHOWN=0
UI_NAMES=()
UI_STATES=()       # ok | skip | fail
UI_TIMES=()

ui_elapsed() { # seconds -> "4s" / "1m 05s"
  local s=$1
  if [ "$s" -ge 60 ]; then printf '%dm %02ds' $((s / 60)) $((s % 60)); else printf '%ds' "$s"; fi
}

ui_bar() { # N TOTAL -> 🟩🟩🟩🟩⬜⬜⬜⬜⬜⬜
  local n=$1 total=$2 width=10 filled i out=""
  [ "$total" -gt 0 ] || total=1
  filled=$((n * width / total))
  for ((i = 0; i < width; i++)); do
    # ${out}: bash 3.2 would read the first byte of a multibyte char after $out as part of the name.
    if [ "$i" -lt "$filled" ]; then out="${out}🟩"; else out="${out}⬜"; fi
  done
  printf '%s' "$out"
}

ui_plan() {
  UI_TOTAL=$1
  UI_START=$SECONDS
  UI_N=0 UI_OPEN=0 UI_SUMMARY_SHOWN=0
  UI_NAMES=() UI_STATES=() UI_TIMES=()
  [ -n "${2:-}" ] && printf '\n%s%s%s  %s(%d step%s)%s\n' "$UI_B" "$2" "$UI_R" "$UI_DIM" "$UI_TOTAL" "$([ "$UI_TOTAL" = 1 ] || echo s)" "$UI_R"
  return 0
}

# Closes the current step with a state; internal.
ui_close() {
  local state=$1 took=$((SECONDS - UI_STEP_START))
  UI_STATES[$((UI_N - 1))]=$state
  UI_TIMES[$((UI_N - 1))]=$took
  UI_OPEN=0
}

ui_step() {
  [ "$UI_OPEN" = 1 ] && ui_done
  UI_N=$((UI_N + 1))
  [ "$UI_N" -gt "$UI_TOTAL" ] && UI_TOTAL=$UI_N
  UI_NAMES[$((UI_N - 1))]=$1
  UI_STATES[$((UI_N - 1))]=run
  UI_TIMES[$((UI_N - 1))]=0
  UI_OPEN=1
  UI_STEP_START=$SECONDS
  printf '\n%s[%d/%d]%s %s%s%s  %s%s%s\n' "$UI_B$UI_CYN" "$UI_N" "$UI_TOTAL" "$UI_R" "$UI_CYN" "$(ui_bar "$UI_N" "$UI_TOTAL")" "$UI_R" "$UI_B" "$1" "$UI_R"
}

ui_ok()   { printf '  ✅ %s\n' "$1"; }
ui_info() { printf '  🔹 %s\n' "$1"; }
ui_warn() { printf '  ⚠️  %s%s%s\n' "$UI_YEL" "$1" "$UI_R"; }

ui_done() {
  [ "$UI_OPEN" = 1 ] || return 0
  ui_close ok
  printf '  ✅ %s%s%s %s(%s)%s\n' "$UI_GRN" "${1:-done}" "$UI_R" "$UI_DIM" "$(ui_elapsed "${UI_TIMES[$((UI_N - 1))]}")" "$UI_R"
}

# Marks the open step failed without exiting (for menus that keep running).
ui_mark_fail() {
  [ "$UI_OPEN" = 1 ] || return 0
  ui_close fail
  printf '  ❌ %sfailed%s\n' "$UI_RED" "$UI_R"
}

ui_skip() {
  [ "$UI_OPEN" = 1 ] || return 0
  ui_close skip
  printf '  ⏩ %sskipped%s%s\n' "$UI_DIM" "${1:+: $1}" "$UI_R"
}

# ui_run <cmd...>: runs a command inside the current step, streaming its output, and times it.
ui_run() {
  local t0=$SECONDS rc=0
  printf '  ⏳ %s%s%s\n' "$UI_DIM" "$*" "$UI_R"
  "$@" || rc=$?
  if [ "$rc" = 0 ]; then
    printf '  ✅ %s%s %s(%s)%s\n' "$UI_R" "$*" "$UI_DIM" "$(ui_elapsed $((SECONDS - t0)))" "$UI_R"
  else
    printf '  ❌ %s%s %s(exit %d, %s)%s\n' "$UI_R" "$*" "$UI_DIM" "$rc" "$(ui_elapsed $((SECONDS - t0)))" "$UI_R"
  fi
  return "$rc"
}

ui_summary() {
  [ "$UI_SUMMARY_SHOWN" = 1 ] && return 0
  [ "$UI_N" -gt 0 ] || return 0
  UI_SUMMARY_SHOWN=1
  local i icon color failed=0
  printf '\n%s📊 Summary%s\n' "$UI_B" "$UI_R"
  for ((i = 0; i < UI_N; i++)); do
    case "${UI_STATES[$i]}" in
      ok) icon="✅" color=$UI_GRN ;;
      skip) icon="⏩" color=$UI_DIM ;;
      *) icon="❌" color=$UI_RED; failed=1 ;;
    esac
    printf '  %s %s%d. %-42s%s %s%s%s\n' "$icon" "$color" $((i + 1)) "${UI_NAMES[$i]}" "$UI_R" "$UI_DIM" "$(ui_elapsed "${UI_TIMES[$i]}")" "$UI_R"
  done
  # Steps the run never reached.
  for ((i = UI_N; i < UI_TOTAL; i++)); do
    printf '  ⚪ %s%d. not reached%s\n' "$UI_DIM" $((i + 1)) "$UI_R"
  done
  if [ "$failed" = 1 ]; then
    printf '  💥 %sfailed after %s%s\n' "$UI_RED" "$(ui_elapsed $((SECONDS - UI_START)))" "$UI_R"
  elif [ "$UI_N" -lt "$UI_TOTAL" ]; then
    printf '  ⏸️  %sstopped after %d of %d steps (%s)%s\n' "$UI_YEL" "$UI_N" "$UI_TOTAL" "$(ui_elapsed $((SECONDS - UI_START)))" "$UI_R"
  else
    printf '  🎉 %sall done in %s%s\n' "$UI_GRN" "$(ui_elapsed $((SECONDS - UI_START)))" "$UI_R"
  fi
}

# ui_fail "message" [exit code]: marks the open step failed, prints the summary, exits.
ui_fail() {
  if [ "$UI_OPEN" = 1 ]; then
    ui_close fail
    printf '  ❌ %sfailed%s\n' "$UI_RED" "$UI_R"
  fi
  ui_summary
  echo "error: $1" >&2
  exit "${2:-1}"
}

# EXIT trap: a step still open on a non-zero exit (e.g. set -e) is a failure.
ui_on_exit() {
  local rc=$1
  if [ "$rc" != 0 ] && [ "$UI_OPEN" = 1 ]; then
    ui_close fail
    printf '  ❌ %sfailed (exit %d)%s\n' "$UI_RED" "$rc" "$UI_R"
    ui_summary
  fi
}
