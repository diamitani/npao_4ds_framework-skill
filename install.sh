#!/usr/bin/env bash
# Install or remove the NPAO skill in a target repo / agent toolkit.
#
# Usage:
#   ./install.sh --target claude|cursor|codex|agents|all --dir <repo>
#   ./install.sh --uninstall --target all --dir <repo>
#   curl -fsSL https://raw.githubusercontent.com/diamitani/npao_4ds_framework-skill/main/install.sh | bash -s -- --target cursor --dir .
#
# Optional:
#   --ref <branch|tag|sha>   Git ref to fetch when not running from a checkout (default: main)
#   --uninstall              Remove installed skill files
#
# npx (from GitHub, no npm publish required):
#   npx --yes github:diamitani/npao_4ds_framework-skill --target cursor --dir .

set -euo pipefail

REPO_SLUG="diamitani/npao_4ds_framework-skill"
DEFAULT_REF="${NPAO_REF:-main}"
REF="$DEFAULT_REF"
TARGET="all"
DEST="."
UNINSTALL=0
RAW_BASE="https://raw.githubusercontent.com/${REPO_SLUG}"

usage() {
  sed -n '2,16p' "$0" | sed 's/^# \?//'
  exit "${1:-0}"
}

log() { printf 'npao-skill: %s\n' "$*"; }
err() { printf 'npao-skill: error: %s\n' "$*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="${2:-}"; shift 2 ;;
    --dir) DEST="${2:-}"; shift 2 ;;
    --ref) REF="${2:-}"; shift 2 ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h|--help) usage 0 ;;
    *) err "unknown argument: $1 (try --help)" ;;
  esac
done

case "$TARGET" in
  claude|cursor|codex|agents|all) ;;
  *) err "invalid --target '$TARGET' (use claude, cursor, codex, agents, or all)" ;;
esac

DEST="$(cd "$DEST" && pwd)" || err "cannot access --dir $DEST"

# Resolve the directory this script lives in (checkout, extracted zip, or npx package).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)" 2>/dev/null || SCRIPT_DIR=""
LOCAL_SKILL=""
LOCAL_MDC=""
LOCAL_SNIPPET=""
if [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/skills/npao/SKILL.md" ]]; then
  LOCAL_SKILL="$SCRIPT_DIR/skills/npao/SKILL.md"
  LOCAL_MDC="$SCRIPT_DIR/.cursor/rules/npao.mdc"
  LOCAL_SNIPPET="$SCRIPT_DIR/snippets/AGENTS.npao.md"
fi

tmpdir=""
cleanup() { [[ -n "$tmpdir" && -d "$tmpdir" ]] && rm -rf "$tmpdir"; }
trap cleanup EXIT

fetch() {
  # fetch <relative-path> <dest-file>
  local rel="$1" dest="$2"
  mkdir -p "$(dirname "$dest")"
  if [[ -n "$LOCAL_SKILL" && -f "$SCRIPT_DIR/$rel" ]]; then
    cp "$SCRIPT_DIR/$rel" "$dest"
    return 0
  fi
  tmpdir="${tmpdir:-$(mktemp -d)}"
  local url="${RAW_BASE}/${REF}/${rel}"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$dest" || err "failed to download $url"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dest" "$url" || err "failed to download $url"
  else
    err "need curl or wget to download the skill (or run this script from a clone)"
  fi
}

install_file() {
  local rel="$1" dest="$2"
  fetch "$rel" "$dest"
  log "installed $dest"
}

remove_file() {
  local dest="$1"
  if [[ -f "$dest" ]]; then
    rm -f "$dest"
    log "removed $dest"
    # prune empty skill directories
    rmdir "$(dirname "$dest")" 2>/dev/null || true
    rmdir "$(dirname "$(dirname "$dest")")" 2>/dev/null || true
  fi
}

AGENTS_START="<!-- NPAO-SKILL:START -->"
AGENTS_END="<!-- NPAO-SKILL:END -->"

upsert_agents() {
  local agents="$DEST/AGENTS.md"
  local snippet_file
  snippet_file="$(mktemp)"
  fetch "snippets/AGENTS.npao.md" "$snippet_file"
  # Strip a trailing newline for clean splicing
  local snippet
  snippet="$(cat "$snippet_file")"
  rm -f "$snippet_file"

  if [[ ! -f "$agents" ]]; then
    printf '%s\n\n%s\n' "# AGENTS" "$snippet" > "$agents"
    log "created $agents"
    return 0
  fi

  if grep -q "$AGENTS_START" "$agents"; then
    # Replace existing marked section
    awk -v start="$AGENTS_START" -v end="$AGENTS_END" -v snippet="$snippet" '
      $0 == start { print snippet; skip=1; next }
      $0 == end { skip=0; next }
      !skip { print }
    ' "$agents" > "$agents.tmp"
    mv "$agents.tmp" "$agents"
    log "updated NPAO section in $agents"
  else
    printf '\n%s\n' "$snippet" >> "$agents"
    log "appended NPAO section to $agents"
  fi
}

remove_agents_section() {
  local agents="$DEST/AGENTS.md"
  [[ -f "$agents" ]] || return 0
  if grep -q "$AGENTS_START" "$agents"; then
    awk -v start="$AGENTS_START" -v end="$AGENTS_END" '
      $0 == start { skip=1; next }
      $0 == end { skip=0; next }
      !skip { print }
    ' "$agents" > "$agents.tmp"
    mv "$agents.tmp" "$agents"
    log "removed NPAO section from $agents"
  fi
}

do_install() {
  local t="$1"
  case "$t" in
    agents)
      install_file "skills/npao/SKILL.md" "$DEST/skills/npao/SKILL.md"
      upsert_agents
      ;;
    claude)
      install_file "skills/npao/SKILL.md" "$DEST/.claude/skills/npao/SKILL.md"
      ;;
    cursor)
      install_file "skills/npao/SKILL.md" "$DEST/.cursor/skills/npao/SKILL.md"
      install_file ".cursor/rules/npao.mdc" "$DEST/.cursor/rules/npao.mdc"
      ;;
    codex)
      upsert_agents
      install_file "skills/npao/SKILL.md" "$DEST/skills/npao/SKILL.md"
      ;;
  esac
}

do_uninstall() {
  local t="$1"
  case "$t" in
    agents)
      remove_file "$DEST/skills/npao/SKILL.md"
      remove_agents_section
      ;;
    claude)
      remove_file "$DEST/.claude/skills/npao/SKILL.md"
      ;;
    cursor)
      remove_file "$DEST/.cursor/skills/npao/SKILL.md"
      remove_file "$DEST/.cursor/rules/npao.mdc"
      ;;
    codex)
      remove_file "$DEST/skills/npao/SKILL.md"
      remove_agents_section
      ;;
  esac
}

TARGETS=("$TARGET")
if [[ "$TARGET" == "all" ]]; then
  TARGETS=(agents claude cursor codex)
fi

for t in "${TARGETS[@]}"; do
  if [[ "$UNINSTALL" -eq 1 ]]; then
    do_uninstall "$t"
  else
    do_install "$t"
  fi
done

if [[ "$UNINSTALL" -eq 1 ]]; then
  log "uninstall complete in $DEST"
else
  log "install complete in $DEST (target: $TARGET, ref: $REF)"
fi
