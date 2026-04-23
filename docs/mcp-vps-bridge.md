# Chavess MCP Bridge for VPS Codex

This guide connects a Codex instance running on a VPS to two Chavess MCP servers without
changing the current `stdio` transport:

- `chavess-vps`: runs on the VPS and manages repositories that live on the VPS.
- `chavess-desktop`: runs on the Windows desktop and is reached from the VPS through a reverse SSH tunnel.

If your agent can consume MCP over HTTP directly, Chavess now also supports
`pnpm chavess mcp serve --http ...`. This bridge guide remains useful when the
agent only supports launching local `stdio` servers.

## Host Layout

- Desktop repo: `C:\Users\Usuário\Desktop\herness\chavess`
- Desktop wrappers:
  - `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.cmd`
  - `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1`
- VPS repo default: `~/chavess`
- VPS Codex config default: `~/.codex/config.toml`

## 1. Prepare the Desktop

1. Enable OpenSSH Server on Windows and confirm it accepts key-based logins.
2. Keep the PowerShell wrapper at `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1`.
3. Start or register the reverse tunnel:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\start-chavess-reverse-tunnel.ps1 `
  -VpsUser root `
  -VpsHost 187.127.8.238 `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519" `
  -KeepAlive
```

To keep the tunnel alive after logon, register a scheduled task:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\register-chavess-reverse-tunnel-task.ps1 `
  -VpsUser root `
  -VpsHost 187.127.8.238 `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519"
```

The tunnel binds `127.0.0.1:2222` on the VPS by default, so the desktop SSH port is not exposed publicly.
Before letting Codex use the bridge, connect once interactively in each direction so both host keys are stored in `known_hosts`.

## 2. Prepare the VPS

Chavess currently requires Node 24+ because `packages/db` uses `node:sqlite`.

Clone the repo once on the VPS, then run the bootstrap script to validate and update the checkout:

```bash
git clone <git-url-for-chavess> ~/chavess
export CHAVESS_REPO_URL=<git-url-for-chavess>
bash ~/chavess/scripts/vps/bootstrap-chavess-vps.sh
```

The bootstrap script:

- verifies `git`, `node`, and `pnpm`
- enforces Node 24+
- clones or fast-forwards `~/chavess`
- runs `pnpm install`

## 3. Register MCP Entries in Codex on the VPS

The registration script appends MCP entries to `~/.codex/config.toml` without touching existing sections.

```bash
export CHAVESS_DESKTOP_SSH_USER=<windows-ssh-user>
bash ~/chavess/scripts/vps/register-codex-mcp.sh
```

Defaults:

- VPS install dir: `~/chavess`
- desktop tunnel host: `127.0.0.1`
- desktop tunnel port: `2222`
- desktop wrapper: `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1`
- MCP names: `chavess-vps`, `chavess-desktop`

Restart the Codex process on the VPS if it does not reload MCP servers dynamically.

## 4. Validate

On the VPS:

```bash
node -v
pnpm -v
cd ~/chavess && pnpm chavess mcp serve
ssh -p 2222 <windows-ssh-user>@127.0.0.1 hostname
```

Inside Codex on the VPS:

1. Call `list_workspace_roots` on `chavess-vps`.
2. Call `project_audit` on a repository that lives on the VPS.
3. Call `project_audit` on `chavess-desktop` with a `cwd` that exists on the desktop.
4. Confirm `mission_list` and `task_list` work on both hosts.

## Security Notes

- Use a dedicated SSH key for the reverse tunnel and desktop access.
- Keep password login disabled on the Windows SSH server.
- Pin both SSH host keys before enabling the Codex MCP entry.
- Keep the reverse port bound to `127.0.0.1`.
- Do not share the Chavess SQLite DB across hosts in this setup.
