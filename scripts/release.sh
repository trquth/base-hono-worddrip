#!/usr/bin/env bash
# Release helper: sets package.json "version", commits it on main, tags the commit and pushes both,
# which deploys to Cloudflare (.github/workflows/deploy.yml). See docs/deployment.md.
#
#   pnpm release [x.y.z | patch | minor | major | current] [--dry-run] [--no-bump] [--skip-checks] [--yes]
#
# Nothing leaves this machine until the final confirmation: the checks run first, then the tag push asks.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REMOTE="${RELEASE_REMOTE:-origin}" # test seam
BRANCH="main"
ASSUME_YES=0
DRY_RUN=0
SKIP_CHECKS=0
BUMP=1

# shellcheck source=lib/ui.sh
. "$ROOT/scripts/lib/ui.sh"
trap 'ui_on_exit $?' EXIT

die() { ui_fail "$1" "${2:-1}"; }

usage() {
  cat <<'USAGE'
Usage: pnpm release [x.y.z | patch | minor | major | current] [options]

  pnpm release 1.2.0     release exactly 1.2.0 (a leading v is fine: v1.2.0)
  pnpm release patch     next patch: 1.1.0 -> 1.1.1
  pnpm release minor     next minor: 1.1.0 -> 1.2.0
  pnpm release major     next major: 1.1.0 -> 2.0.0
  pnpm release current   release the version already in package.json (e.g. one you edited by hand)
  pnpm release           current when package.json is ahead of the last v* tag, otherwise patch
  patch/minor/major count from the higher of package.json's version and the last v* tag.

Sets "version" in package.json to <x.y.z>, commits it on main ("chore(release): v<x.y.z>"), tags that
commit as v<x.y.z> and pushes main + the tag together. Pushing the tag deploys the Worker: GitHub
Actions re-runs typecheck, test and build, then deploys that build to Cloudflare.

Steps
  1. Checks: on main, clean working tree (an edited "version" in package.json is allowed: it goes
     into the release commit), not behind origin/main (local-only commits are pushed with the
     release, listed first), tag unused, version above the last release and not below package.json
  2. pnpm install --frozen-lockfile, typecheck, test, build       (--skip-checks to skip; CI runs them again)
  3. Summary and confirm (y/N), then bump package.json + commit
  4. git tag v<x.y.z>, git push --atomic origin main v<x.y.z>   (both land, or neither does)

Options
  --dry-run        Run the checks and print what would happen; bump, tag and push nothing
  --no-bump        Leave package.json alone; tag the current HEAD (no release commit)
  --skip-checks    Skip install/typecheck/test/build
  --yes, -y        Don't ask for the final confirmation (CI only)
USAGE
}

# confirm_release <tag>: y/N before anything is committed, tagged or pushed.
confirm_release() {
  local ans
  [ "$ASSUME_YES" = 1 ] && return 0
  [ -t 0 ] || die "refusing to release without a terminal. Re-run interactively, or pass --yes." 2
  printf '  ❓ Release %s? [y/N] ' "$1"
  read -r ans
  [[ $ans =~ ^[Yy]([Ee][Ss])?$ ]] || { echo "  ⏭️  Cancelled, nothing was changed."; exit 1; }
}

# print_release_summary <pkg> <version> <tag> <last> <ahead>
print_release_summary() {
  echo "📋 Summary"
  echo "   Version:  $1 (package.json) → $2"
  echo "   Tag:      $3 on $BRANCH"
  echo "   Changes since $([ -n "$4" ] && echo "v$4" || echo 'the first commit'):"
  git --no-pager log --format='     %h %s' -20 ${4:+"v$4..HEAD"}
  [ "$5" -gt 0 ] && echo "   ($5 of them not on $REMOTE yet; they are pushed with the release)"
  echo "   Will push: $BRANCH + $3 to $REMOTE → GitHub Actions checks and deploys to Cloudflare"
  return 0
}

# Highest existing vX.Y.Z tag (local + fetched), or empty. `|| true`: no releases yet is not an error.
latest_release() {
  { git tag -l 'v[0-9]*.[0-9]*.[0-9]*' | sed 's/^v//' | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' || true; } | sort -t. -k1,1n -k2,2n -k3,3n | tail -1
}

# "version" from package.json.
pkg_version() { node -p "require('./package.json').version"; }

# Rewrites only the "version" field. package.json round-trips through JSON.stringify(…, 2) unchanged;
# pnpm-lock.yaml doesn't record the root package version, so it doesn't change.
set_pkg_version() {
  node -e '
    const fs = require("fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    pkg.version = process.argv[1];
    fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  ' "$1"
}

# only_version_changed: package.json differs from HEAD in its "version" field only.
only_version_changed() {
  node -e '
    const { execSync } = require("child_process");
    const strip = (txt) => { const p = JSON.parse(txt); delete p.version; return JSON.stringify(p); };
    const head = execSync("git show HEAD:package.json", { encoding: "utf8" });
    const work = require("fs").readFileSync("package.json", "utf8");
    process.exit(strip(head) === strip(work) ? 0 : 1);
  '
}

# next_version <x.y.z> <patch|minor|major>
next_version() {
  local major minor patch
  IFS=. read -r major minor patch <<< "$1"
  case "$2" in
    patch) echo "$major.$minor.$((patch + 1))" ;;
    minor) echo "$major.$((minor + 1)).0" ;;
    major) echo "$((major + 1)).0.0" ;;
  esac
}

# version_gt A B: A > B (both x.y.z).
version_gt() {
  [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" = "$1" ]
}

main() {
  local args=() a
  for a in "$@"; do
    case "$a" in
      --yes|-y) ASSUME_YES=1 ;;
      --dry-run) DRY_RUN=1 ;;
      --skip-checks) SKIP_CHECKS=1 ;;
      --no-bump) BUMP=0 ;;
      help|-h|--help) usage; exit 0 ;;
      -*) usage >&2; die "unknown option '$a'" 2 ;;
      *) args+=("$a") ;;
    esac
  done
  [ ${#args[@]} -le 1 ] || { usage >&2; die "expected at most one version or bump, e.g. pnpm release 1.2.0 or pnpm release patch" 2; }

  # A keyword (or none) is resolved once tags are fetched (step 1); an explicit version is used as given.
  local kind="" version=""
  case "${args[0]:-}" in
    ""|current|patch|minor|major) kind=${args[0]:-} ;;
    *)
      version=${args[0]#v}
      [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
        die "expected x.y.z (e.g. 1.2.0) or patch | minor | major, got '${args[0]}'" 2
      ;;
  esac
  local tag=${version:+v$version}

  ui_plan 4 "🚢 Release ${tag:-${kind:-next version}}$([ "$DRY_RUN" = 1 ] && echo ' (dry run)')"

  ui_step "Repository checks"
  git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "not a git repository"
  local current
  current=$(git symbolic-ref --short -q HEAD || true)
  [ "$current" = "$BRANCH" ] || die "releases are cut from $BRANCH; you are on '${current:-detached HEAD}'. Run: git checkout $BRANCH"
  ui_ok "on $BRANCH"
  local dirty edited=0
  dirty=$(git status --porcelain)
  case "$dirty" in
    " M package.json"|"M  package.json"|"MM package.json")
      if only_version_changed; then
        [ "$BUMP" = 1 ] || die "package.json has an edited \"version\", which --no-bump would leave uncommitted. Commit it or drop --no-bump."
        edited=1
        dirty=""
        ui_ok "working tree clean except an edited \"version\" in package.json"
      fi
      ;;
  esac
  if [ -n "$dirty" ]; then
    ui_warn "Uncommitted changes:"
    printf '%s\n' "$dirty" | sed 's/^/      /'
    # A real release must tag exactly what is pushed; a dry run changes nothing, so it only warns.
    [ "$DRY_RUN" = 1 ] || die "working tree has uncommitted changes (above). Commit or stash them first: git add -A && git commit, or git stash -u"
    ui_warn "warning: a real release would stop here until these are committed or stashed."
  elif [ "$edited" = 0 ]; then
    ui_ok "working tree clean"
  fi

  git fetch --quiet --tags "$REMOTE" "$BRANCH" || die "could not fetch from $REMOTE. If the error above says 'Permission denied (publickey)', git can't use your SSH key in this shell: check 'ssh -T git@github.com' and your ssh-agent."
  ui_ok "fetched $REMOTE"
  local head remote_head ahead=0
  head=$(git rev-parse HEAD)
  remote_head=$(git rev-parse "$REMOTE/$BRANCH")
  if [ "$head" != "$remote_head" ]; then
    if git merge-base --is-ancestor "$head" "$remote_head"; then
      die "$BRANCH is behind $REMOTE/$BRANCH. Run: git pull"
    elif git merge-base --is-ancestor "$remote_head" "$head"; then
      # Fine: the release pushes $BRANCH together with the tag (--atomic), so these go out with it.
      ahead=$(git rev-list --count "$REMOTE/$BRANCH..HEAD")
      ui_warn "$BRANCH is $ahead commit(s) ahead of $REMOTE; they will be pushed with the release:"
      git --no-pager log --format='      %h %s' "$REMOTE/$BRANCH..HEAD"
    else
      die "$BRANCH and $REMOTE/$BRANCH have diverged. Reconcile them first."
    fi
  else
    ui_ok "in sync with $REMOTE/$BRANCH"
  fi

  local last pkg
  last=$(latest_release)
  pkg=$(pkg_version) || die "could not read the version from package.json"
  # No argument: release package.json's version if it is ahead of the last tag, otherwise bump the patch.
  if [ -z "$kind" ] && [ -z "$version" ]; then
    if [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && { [ -z "$last" ] || version_gt "$pkg" "$last"; }; then kind=current; else kind=patch; fi
  fi
  if [ "$kind" = "current" ]; then
    [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "package.json version '$pkg' is not x.y.z; fix it or pass a version"
    version=$pkg
    tag="v$version"
    ui_info "current: releasing package.json's version $version"
  elif [ -n "$kind" ]; then
    # Count from wherever the project really is: the higher of package.json and the last release tag.
    local base="0.0.0" from="nothing released yet"
    if [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && version_gt "$pkg" "$base"; then base=$pkg from="package.json"; fi
    if [ -n "$last" ] && version_gt "$last" "$base"; then base=$last from="tag v$last"; fi
    if [ -n "$last" ] && [ "$last" = "$base" ] && [ "$from" = "package.json" ]; then from="package.json = tag v$last"; fi
    version=$(next_version "$base" "$kind")
    tag="v$version"
    ui_info "$kind: $base → $version (base: $from)"
  fi

  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    die "tag $tag already exists. Pick a higher version."
  fi
  [ -z "$(git ls-remote --tags "$REMOTE" "refs/tags/$tag")" ] || die "tag $tag already exists on $REMOTE. Pick a higher version."
  ui_ok "tag $tag is unused"

  if [ -n "$last" ]; then
    version_gt "$version" "$last" || die "$tag is not above the last release v$last."
  fi
  ui_ok "above the last release ($([ -n "$last" ] && echo "v$last" || echo none))"
  local bump=0
  if [ "$BUMP" = 1 ]; then
    [[ $pkg =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "package.json version '$pkg' is not x.y.z; fix it or use --no-bump"
    version_gt "$pkg" "$version" && die "$tag is below package.json version $pkg. Pick $pkg or higher."
    { [ "$pkg" != "$version" ] || [ "$edited" = 1 ]; } && bump=1
  fi
  if [ "$bump" = 1 ]; then
    ui_ok "package.json: $pkg -> $version$([ "$edited" = 1 ] && echo ' (your edit)') (committed as \"chore(release): $tag\")"
  else
    ui_ok "package.json: $pkg (unchanged)"
  fi
  ui_info "Releasing $tag from $BRANCH @ $(git log -1 --format='%h %s')"
  ui_done "repository ready"

  ui_step "Install, typecheck, test, build"
  if [ "$SKIP_CHECKS" = 1 ]; then
    ui_skip "--skip-checks"
  else
    ui_run pnpm install --frozen-lockfile || die "pnpm install --frozen-lockfile failed (is pnpm-lock.yaml up to date?)"
    ui_run pnpm typecheck || die "typecheck failed"
    ui_run pnpm test || die "tests failed"
    ui_run pnpm build || die "build failed"
    ui_done "all checks passed"
  fi

  if [ "$DRY_RUN" = 1 ]; then
    ui_step "Version commit"
    print_release_summary "$pkg" "$version" "$tag" "$last" "$ahead"
    if [ "$bump" = 1 ]; then
      ui_info "Would: set package.json version to $version, commit \"chore(release): $tag\""
    else
      ui_info "Would leave package.json at $pkg (no release commit)"
    fi
    ui_skip "dry run"
    ui_step "Tag and push (deploy)"
    ui_info "Would run: git tag $tag && git push --atomic $REMOTE $BRANCH $tag"
    [ "$ahead" -gt 0 ] && ui_info "($BRANCH also carries the $ahead unpushed commit(s) listed above)"
    ui_skip "dry run"
    ui_summary
    exit 0
  fi

  ui_step "Version commit"
  print_release_summary "$pkg" "$version" "$tag" "$last" "$ahead"
  if [ "$bump" = 1 ]; then
    confirm_release "$tag"
    set_pkg_version "$version"
    git add package.json
    git commit -q -m "chore(release): $tag"
    ui_ok "Committed $(git rev-parse --short HEAD) chore(release): $tag"
    ui_done "package.json is $version"
  else
    confirm_release "$tag"
    ui_skip "package.json already at $pkg"
  fi

  ui_step "Tag and push (deploy)"
  # Lightweight tag: the workflow needs the plain commit SHA.
  git tag "$tag"
  ui_ok "tagged $(git rev-parse --short HEAD) as $tag"
  # --atomic: main and the tag land together or not at all, so a tag never points at an unpushed commit.
  if ! ui_run git push --atomic "$REMOTE" "refs/heads/$BRANCH" "refs/tags/$tag"; then
    git tag -d "$tag" >/dev/null
    if [ "$bump" = 1 ] && [ "$edited" = 1 ]; then
      git reset -q --soft HEAD~1 && git reset -q -- package.json # keep the user's edited version in the working tree
    elif [ "$bump" = 1 ]; then
      git reset -q --keep HEAD~1
    fi
    die "push failed; the local tag$([ "$bump" = 1 ] && echo ' and release commit were' || echo ' was') removed. Nothing was deployed. If the error above says 'Permission denied (publickey)', git can't use your SSH key in this shell: check 'ssh -T git@github.com' and your ssh-agent."
  fi
  # The tag is only a trigger once it is on the remote: confirm it really arrived before claiming success.
  if [ -z "$(git ls-remote --tags "$REMOTE" "refs/tags/$tag" 2>/dev/null)" ]; then
    die "the push reported success but $tag is not on $REMOTE. Check the remote, then push it with: git push $REMOTE $tag" 1
  fi
  ui_ok "$tag is on $REMOTE"
  ui_done "Pushed $tag"
  ui_summary

  echo
  echo "Pushed $tag. GitHub Actions 'Deploy to Cloudflare' now runs the checks and deploys the Worker."
  echo "Watch: GitHub → Actions."
  local repo_path
  repo_path=$(git remote get-url "$REMOTE" | sed -E 's#^(git@[^:]+:|https?://[^/]+/)##; s#\.git$##')
  echo "Actions: https://github.com/$repo_path/actions"
  # Optional deployed URL, from the environment or .env (read with grep, never sourced: .env holds secrets).
  local url=${RELEASE_WORKER_URL:-}
  [ -n "$url" ] || url=$(grep -E '^RELEASE_WORKER_URL=' .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d "\"' " || true)
  [ -z "$url" ] || echo "Worker:  $url, once the deploy finishes"
}

main "$@"
