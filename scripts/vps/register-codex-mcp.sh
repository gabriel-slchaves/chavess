#!/usr/bin/env bash
set -euo pipefail

CONFIG_PATH="${CODEX_CONFIG_PATH:-$HOME/.codex/config.toml}"
INSTALL_DIR="${CHAVESS_INSTALL_DIR:-$HOME/chavess}"
VPS_MCP_NAME="${CHAVESS_VPS_MCP_NAME:-chavess-vps}"
DESKTOP_MCP_NAME="${CHAVESS_DESKTOP_MCP_NAME:-chavess-desktop}"
DESKTOP_SSH_USER="${CHAVESS_DESKTOP_SSH_USER:-}"
DESKTOP_TUNNEL_HOST="${CHAVESS_DESKTOP_TUNNEL_HOST:-127.0.0.1}"
DESKTOP_TUNNEL_PORT="${CHAVESS_DESKTOP_TUNNEL_PORT:-2222}"
DESKTOP_WRAPPER="${CHAVESS_DESKTOP_WRAPPER:-C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1}"

mkdir -p "$(dirname "$CONFIG_PATH")"
touch "$CONFIG_PATH"

if [ -s "$CONFIG_PATH" ]; then
  cp "$CONFIG_PATH" "$CONFIG_PATH.bak.$(date +%Y%m%d%H%M%S)"
fi

append_section() {
  local section_name="$1"
  local section_body="$2"
  if grep -Fq "[mcp_servers.$section_name]" "$CONFIG_PATH"; then
    echo "Skipping existing MCP section: $section_name"
    return
  fi
  printf "\n%s\n" "$section_body" >> "$CONFIG_PATH"
  echo "Added MCP section: $section_name"
}

VPS_SECTION=$(cat <<EOF
[mcp_servers.$VPS_MCP_NAME]
command = "bash"
args = ["-lc", "cd '$INSTALL_DIR' && pnpm chavess mcp serve"]
EOF
)

append_section "$VPS_MCP_NAME" "$VPS_SECTION"

if [ -n "$DESKTOP_SSH_USER" ]; then
  DESKTOP_SECTION=$(cat <<EOF
[mcp_servers.$DESKTOP_MCP_NAME]
command = "ssh"
args = [
  "-T",
  "-p",
  "$DESKTOP_TUNNEL_PORT",
  "-o",
  "BatchMode=yes",
  "-o",
  "StrictHostKeyChecking=yes",
  "$DESKTOP_SSH_USER@$DESKTOP_TUNNEL_HOST",
  "powershell",
  "-NoLogo",
  "-NoProfile",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  '$DESKTOP_WRAPPER',
]
EOF
)
  append_section "$DESKTOP_MCP_NAME" "$DESKTOP_SECTION"
else
  echo "Skipping desktop MCP registration because CHAVESS_DESKTOP_SSH_USER is not set."
fi

echo "Codex MCP configuration written to: $CONFIG_PATH"
