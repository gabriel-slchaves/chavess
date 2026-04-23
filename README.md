# Chavess Engineering

Chavess is a local-first control plane for Harness Engineering. It manages projects,
missions, atomic tasks, local agent runs, quality gates, and memory using a SQLite
operational store plus a portable `.chavess/` contract inside each project.

Repository: <https://github.com/gabriel-slchaves/chavess>

## MVP Commands

```bash
pnpm install
pnpm chavess init --cwd ..
pnpm chavess audit --cwd ..
pnpm chavess mission create "Bootstrap Chavess" --objective "Create the first working harness cycle" --cwd ..
pnpm chavess plan --cwd ..
pnpm chavess task list --cwd ..
pnpm chavess gates TASK-001 --cwd ..
pnpm chavess daemon start --cwd ..
```

## AI-Native Increment

Manual mode remains the default. Enable AI per project only when needed:

```bash
pnpm chavess ai mode assisted --cwd .
pnpm chavess plan --ai --cwd .
pnpm chavess run TASK-001 --ai --cwd .
pnpm chavess ai approvals --cwd .
pnpm chavess ai stop --cwd .
```

The daemon also exposes local auth, encrypted API key storage, model routing,
chat sessions, approvals, events, and AI settings for the UI control center.
API keys are encrypted under `CHAVESS_MASTER_KEY` or a generated key in the
global Chavess home.

## MCP Server

Chavess now ships a local stdio MCP server so any MCP-capable agent can drive
the harness across registered projects or explicit workspace paths:

```bash
pnpm chavess mcp serve
```

It can also expose MCP over Streamable HTTP for agents that connect through an API:

```bash
pnpm chavess mcp serve --http --host 127.0.0.1 --port 4310 --path /mcp
```

Optional hardening for remote clients:

```bash
set CHAVESS_MCP_API_KEY=replace-me
pnpm chavess mcp serve --http --host 0.0.0.0 --port 4310 --path /mcp --allowed-host example.com
```

The server exposes structured tools for `project_*`, `mission_*`, `task_*`,
`memory_sync`, `list_workspace_roots`, and a safe allow-listed `chavess_cli`
wrapper for advanced CLI flows. It also exposes read-only resources for the
project dashboard and `.chavess` contract files.

To bridge a Codex instance running on a VPS to both VPS-hosted and desktop-hosted
projects without changing the `stdio` transport, use the operational guide in
`docs/mcp-vps-bridge.md` plus the helper scripts under `scripts/vps/` and
`scripts/windows/`.

For the full installation manual covering local, VPS-only, and hybrid setups,
see `docs/manual-instalacao-mcp-chavess.md`.

The daemon exposes a local API on `http://localhost:4242`. The UI runs with:

```bash
pnpm dev:ui
```

## Architecture

- `cli`: human and agent command surface.
- `server`: local daemon/API used by CLI and UI.
- `ui`: React/Vite dashboard.
- `packages/ai-runtime`: AI providers, planner, builder, evaluator, chat, orchestrator, and command safety policy.
- `packages/mcp-server`: MCP server that exposes Chavess tools, resources, prompts, and a safe CLI wrapper for AI agents.
- `packages/shared`: public domain types and validators.
- `packages/db`: SQLite schema and repositories using Node 24 `node:sqlite`.
- `packages/runner`: `.chavess/` contract management, local runs, gates, evaluation, and memory sync.
