#!/usr/bin/env bash
# Build a portable npao.skill.zip anyone can download and unpack into a repo,
# then run install.sh --target <adapter> --dir <repo>.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="$ROOT/packages"
OUT="$OUT_DIR/npao.skill.zip"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/npao-skill/skills/npao" \
  "$STAGE/npao-skill/.cursor/rules" \
  "$STAGE/npao-skill/snippets"

cp "$ROOT/SKILL.md" "$STAGE/npao-skill/SKILL.md"
cp "$ROOT/skills/npao/SKILL.md" "$STAGE/npao-skill/skills/npao/SKILL.md"
cp "$ROOT/install.sh" "$STAGE/npao-skill/install.sh"
chmod +x "$STAGE/npao-skill/install.sh"
cp "$ROOT/.cursor/rules/npao.mdc" "$STAGE/npao-skill/.cursor/rules/npao.mdc"
cp "$ROOT/snippets/AGENTS.npao.md" "$STAGE/npao-skill/snippets/AGENTS.npao.md"
cp "$ROOT/README.md" "$STAGE/npao-skill/README.md"
cp "$ROOT/LICENSE" "$STAGE/npao-skill/LICENSE"
cp "$ROOT/package.json" "$STAGE/npao-skill/package.json"
[[ -f "$ROOT/AGENTS.md" ]] && cp "$ROOT/AGENTS.md" "$STAGE/npao-skill/AGENTS.md"

mkdir -p "$OUT_DIR"
rm -f "$OUT"

if command -v zip >/dev/null 2>&1; then
  (cd "$STAGE" && zip -qr "$OUT" npao-skill)
else
  python3 - "$STAGE" "$OUT" << 'PY'
import sys, zipfile
from pathlib import Path
stage, out = Path(sys.argv[1]), Path(sys.argv[2])
with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for path in sorted(stage.rglob("*")):
        if path.is_file():
            zf.write(path, path.relative_to(stage).as_posix())
PY
fi

echo "wrote $OUT ($(wc -c < "$OUT") bytes)"
