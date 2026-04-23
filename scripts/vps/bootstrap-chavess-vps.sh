#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${CHAVESS_REPO_URL:-}"
INSTALL_DIR="${CHAVESS_INSTALL_DIR:-$HOME/chavess}"
BRANCH="${CHAVESS_BRANCH:-main}"

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

require_command git
require_command node
require_command pnpm

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 24 ]; then
  echo "Chavess requires Node 24+ on the VPS. Current version: $(node -v)" >&2
  exit 1
fi

if [ -z "$REPO_URL" ]; then
  echo "Set CHAVESS_REPO_URL to the Git URL for the Chavess repository." >&2
  exit 1
fi

if [ -d "$INSTALL_DIR/.git" ]; then
  git -C "$INSTALL_DIR" remote set-url origin "$REPO_URL"
  git -C "$INSTALL_DIR" fetch origin "$BRANCH" --depth 1
  git -C "$INSTALL_DIR" checkout "$BRANCH"
  git -C "$INSTALL_DIR" pull --ff-only origin "$BRANCH"
else
  git clone --branch "$BRANCH" "$REPO_URL" "$INSTALL_DIR"
fi

if command -v corepack >/dev/null 2>&1; then
  corepack enable >/dev/null 2>&1 || true
fi

cd "$INSTALL_DIR"
pnpm install --frozen-lockfile || pnpm install

cat <<EOF
Chavess prepared at: $INSTALL_DIR

Next steps:
  export CHAVESS_DESKTOP_SSH_USER=<windows-ssh-user>
  bash $INSTALL_DIR/scripts/vps/register-codex-mcp.sh
EOF
