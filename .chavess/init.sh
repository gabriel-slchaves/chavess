#!/bin/sh
set -e

echo "=== CHAVESS BOOTSTRAP: Chavess ==="
cat .chavess/AGENTS.md
echo ""
cat .chavess/progress.md
echo ""
cat .chavess/memory/LEARNINGS.md
echo ""
echo "=== QUALITY GATES CONFIG ==="
cat .chavess/config.json
