#!/usr/bin/env node
import { Command } from "commander";
import {
  executeApprovedAction,
  handleChatMessage,
  orchestrateEvaluate,
  orchestrateGates,
  orchestratePlan,
  orchestrateRun,
  stopAi,
  type AiOrchestratorResult,
} from "@chavess/ai-runtime";
import { ChavessDb, resolveChavessDbPath } from "@chavess/db";
import {
  DEFAULT_MCP_HTTP_HOST,
  DEFAULT_MCP_HTTP_PATH,
  DEFAULT_MCP_HTTP_PORT,
  startChavessMcpHttpServer,
  startChavessMcpServer,
} from "@chavess/mcp-server";
import {
  auditProject,
  createMission,
  createTask,
  evaluateTask,
  planNextTask,
  registerCurrentProject,
  requireProject,
  runGates,
  runTask,
  syncMemory,
} from "@chavess/runner";
import {
  DEFAULT_DAEMON_PORT,
  assertAdapterType,
  assertAgentRole,
  assertAiMode,
  assertAiModelRole,
  assertApiKeyProvider,
} from "@chavess/shared";
import { startServer } from "@chavess/server";

interface CwdOption {
  cwd?: string;
}

interface AiOptions extends CwdOption {
  ai?: boolean;
  mode?: string;
}

function collectOption(value: string, previous: string[]): string[] {
  return [...previous, value];
}

const program = new Command();

program
  .name("chavess")
  .description("Chavess Engineering CLI - local Harness Engineering control plane")
  .version("0.1.0")
  .option("--db <path>", "SQLite database path", resolveChavessDbPath());

program
  .command("init")
  .description("Create or refresh the .chavess contract and register this project")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--name <name>", "Project name")
  .option("--description <text>", "Project description")
  .option("--force", "Overwrite existing .chavess template files", false)
  .action((options: CwdOption & { name?: string; description?: string; force?: boolean }) => {
    withDb((db) => {
      const result = registerCurrentProject(db, {
        cwd: options.cwd ?? process.cwd(),
        ...(options.name ? { name: options.name } : {}),
        ...(options.description ? { description: options.description } : {}),
        ...(options.force !== undefined ? { force: options.force } : {}),
      });
      console.log(`Chavess initialized: ${result.project.name}`);
      console.log(`Project id: ${result.project.id}`);
      console.log(`Contract: ${result.chavessDir}`);
    });
  });

program
  .command("audit")
  .description("Inspect a project and print migration/tooling gaps")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--json", "Print JSON output", false)
  .action((options: CwdOption & { json?: boolean }) => {
    const result = auditProject(options.cwd ?? process.cwd());
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }
    console.log(`Audit: ${result.cwd}`);
    console.log(`Stack: ${result.detectedStack.join(", ") || "unknown"}`);
    console.log(`Migration risk: ${result.migrationRisk}`);
    console.log("Quality gates:");
    for (const gate of result.qualityGates) {
      console.log(`- ${gate.name}: ${gate.command}`);
    }
    if (result.gaps.length > 0) {
      console.log("Gaps:");
      for (const gap of result.gaps) {
        console.log(`- ${gap}`);
      }
    }
  });

const mission = program.command("mission").description("Manage missions");

mission
  .command("create")
  .argument("<title>", "Mission title")
  .requiredOption("--objective <text>", "Mission objective")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((title: string, options: CwdOption & { objective: string }) => {
    withDb((db) => {
      const created = createMission(db, options.cwd ?? process.cwd(), title, options.objective);
      console.log(`${created.identifier}: ${created.title}`);
      console.log(created.specPath);
    });
  });

mission
  .command("list")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((options: CwdOption) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      for (const item of db.listMissions(project.id)) {
        console.log(`${item.identifier}\t${item.status}\t${item.title}`);
      }
    });
  });

program
  .command("plan")
  .description("Create the first atomic task for a mission when no tasks exist yet")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--mission <id>", "Mission identifier")
  .option("--ai", "Use the AI planner/orchestrator", false)
  .option("--mode <mode>", "AI mode: manual, assisted or autonomous")
  .action(async (options: AiOptions & { mission?: string }) => {
    await withDbAsync(async (db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      applyModeOption(db, project.id, options.mode);
      if (options.ai) {
        const result = await orchestratePlan(db, {
          projectId: project.id,
          ...(options.mission ? { missionIdentifier: options.mission } : {}),
        });
        printAiResult(result);
        return;
      }
      const tasks = planNextTask(db, options.cwd ?? process.cwd(), options.mission);
      for (const item of tasks) {
        console.log(`${item.identifier}: ${item.title}`);
      }
    });
  });

const task = program.command("task").description("Manage tasks");

task
  .command("create")
  .argument("<title>", "Task title")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--mission <id>", "Mission identifier")
  .option("--role <role>", "Agent role", "generator")
  .action((title: string, options: CwdOption & { mission?: string; role: string }) => {
    withDb((db) => {
      const created = createTask(db, options.cwd ?? process.cwd(), title, {
        ...(options.mission ? { missionIdentifier: options.mission } : {}),
        assigneeRole: assertAgentRole(options.role),
      });
      console.log(`${created.identifier}: ${created.title}`);
      console.log(created.specPath);
    });
  });

task
  .command("list")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((options: CwdOption) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      for (const item of db.listTasks(project.id)) {
        console.log(`${item.identifier}\t${item.status}\t${item.assigneeRole}\t${item.title}`);
      }
    });
  });

program
  .command("run")
  .argument("<task>", "Task identifier, e.g. TASK-001")
  .description("Checkout and execute a task through a local adapter")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--adapter <type>", "Adapter type", "process")
  .option("--role <role>", "Agent role")
  .option("--command <command>", "Process command; supports {task}, {cwd}, {spec}")
  .option("--ai", "Use the AI builder/orchestrator", false)
  .option("--mode <mode>", "AI mode: manual, assisted or autonomous")
  .action(
    async (
      taskIdentifier: string,
      options: AiOptions & { adapter: string; role?: string; command?: string },
    ) => {
      await withDbAsync(async (db) => {
        const project = requireProject(db, options.cwd ?? process.cwd());
        applyModeOption(db, project.id, options.mode);
        if (options.ai) {
          const result = await orchestrateRun(db, {
            projectId: project.id,
            taskIdentifier,
            ...(options.command ? { command: options.command } : {}),
          });
          printAiResult(result);
          return;
        }
        const result = await runTask(db, {
          cwd: options.cwd ?? process.cwd(),
          taskIdentifier,
          adapter: assertAdapterType(options.adapter),
          ...(options.role ? { agentRole: assertAgentRole(options.role) } : {}),
          ...(options.command ? { command: options.command } : {}),
        });
        console.log(`Run ${result.run.id}: ${result.run.status}`);
        console.log(`Exit code: ${result.run.exitCode}`);
      });
    },
  );

program
  .command("gates")
  .argument("[task]", "Task identifier")
  .description("Run configured quality gates")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--ai", "Use the AI gate orchestrator", false)
  .option("--mode <mode>", "AI mode: manual, assisted or autonomous")
  .action(async (taskIdentifier: string | undefined, options: AiOptions) => {
    await withDbAsync(async (db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      applyModeOption(db, project.id, options.mode);
      if (options.ai) {
        const result = await orchestrateGates(db, {
          projectId: project.id,
          ...(taskIdentifier ? { taskIdentifier } : {}),
        });
        printAiResult(result);
        return;
      }
      const summary = await runGates(db, options.cwd ?? process.cwd(), taskIdentifier);
      for (const result of summary.results) {
        console.log(`${result.status.toUpperCase()}\t${result.name}\t${result.command}`);
      }
    });
  });

program
  .command("evaluate")
  .argument("<task>", "Task identifier")
  .description("Evaluate latest gate results and mark the task done or blocked")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--ai", "Use the AI evaluator/orchestrator", false)
  .option("--mode <mode>", "AI mode: manual, assisted or autonomous")
  .action(async (taskIdentifier: string, options: AiOptions) => {
    await withDbAsync(async (db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      applyModeOption(db, project.id, options.mode);
      if (options.ai) {
        const result = await orchestrateEvaluate(db, { projectId: project.id, taskIdentifier });
        printAiResult(result);
        return;
      }
      const summary = evaluateTask(db, options.cwd ?? process.cwd(), taskIdentifier);
      console.log(`Evaluator ${summary.passed ? "PASS" : "FAIL"}: ${summary.task.identifier}`);
      console.log(`Status: ${summary.status}`);
      if (summary.failedGates.length > 0) {
        console.log(`Failed gates: ${summary.failedGates.join(", ")}`);
      }
    });
  });

const memory = program.command("memory").description("Manage Chavess memory");

memory
  .command("sync")
  .description("Index project learnings and ADRs into SQLite")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((options: CwdOption) => {
    withDb((db) => {
      const synced = syncMemory(db, options.cwd ?? process.cwd());
      console.log(`Synced ${synced.length} memory entries.`);
    });
  });

const ai = program.command("ai").description("Manage AI-native Chavess controls");

ai.command("mode")
  .argument("[mode]", "manual, assisted or autonomous")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((mode: string | undefined, options: CwdOption) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      const settings = mode
        ? db.upsertAiSettings({
            projectId: project.id,
            mode: assertAiMode(mode),
            requireApproval: mode !== "autonomous",
            allowExecution: mode === "autonomous",
          })
        : db.getAiSettings(project.id);
      console.log(`AI mode: ${settings.mode}`);
      console.log(`requireApproval: ${settings.requireApproval}`);
      console.log(`allowExecution: ${settings.allowExecution}`);
    });
  });

ai.command("models")
  .description("List or register role-based AI models")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--role <role>", "planner, builder, evaluator or chat")
  .option("--provider <provider>", "openai, anthropic, openrouter or custom")
  .option("--model <model>", "Model id to register")
  .option("--disabled", "Register the model as disabled", false)
  .action((options: CwdOption & { role?: string; provider?: string; model?: string; disabled?: boolean }) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      if (options.role || options.provider || options.model) {
        if (!options.role || !options.provider || !options.model) {
          throw new Error("--role, --provider and --model are required together.");
        }
        const model = db.upsertAiModel({
          projectId: project.id,
          role: assertAiModelRole(options.role),
          provider: assertApiKeyProvider(options.provider),
          model: options.model,
          enabled: !options.disabled,
        });
        console.log(`${model.role}\t${model.provider}\t${model.model}\t${model.enabled ? "enabled" : "disabled"}`);
        return;
      }
      for (const model of db.ensureDefaultAiModels(project.id)) {
        console.log(`${model.role}\t${model.provider}\t${model.model}\t${model.enabled ? "enabled" : "disabled"}`);
      }
    });
  });

ai.command("chat")
  .argument("<message...>", "Natural language message")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--session <id>", "Existing chat session id")
  .action(async (messageParts: string[], options: CwdOption & { session?: string }) => {
    await withDbAsync(async (db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      const session =
        options.session ??
        db.listAiChatSessions(project.id)[0]?.id ??
        db.createAiChatSession({ projectId: project.id, title: "CLI Chat" }).id;
      const result = await handleChatMessage(db, project.id, session, messageParts.join(" "));
      console.log(result.assistantMessage.content);
      if (result.action) {
        console.log(`Approval: ${result.action.id} (${result.action.status})`);
      }
    });
  });

ai.command("approvals")
  .description("List pending AI approvals")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--all", "Show all statuses", false)
  .action((options: CwdOption & { all?: boolean }) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      for (const action of db.listAiActionRequests(project.id, options.all ? undefined : "pending")) {
        console.log(`${action.id}\t${action.status}\t${action.risk}\t${action.title}`);
      }
    });
  });

ai.command("approve")
  .argument("<action>", "Approval/action id")
  .action(async (actionId: string) => {
    await withDbAsync(async (db) => {
      db.updateAiActionRequestStatus(actionId, "approved", "Aprovado pelo CLI.");
      printAiResult(await executeApprovedAction(db, actionId));
    });
  });

ai.command("reject")
  .argument("<action>", "Approval/action id")
  .option("--reason <text>", "Decision reason", "Rejeitado pelo CLI.")
  .action((actionId: string, options: { reason: string }) => {
    withDb((db) => {
      const action = db.updateAiActionRequestStatus(actionId, "rejected", options.reason);
      console.log(`${action.id}\t${action.status}\t${action.title}`);
    });
  });

ai.command("stop")
  .description("Immediately disable AI and return to manual mode")
  .option("--cwd <path>", "Project directory", process.cwd())
  .action((options: CwdOption) => {
    withDb((db) => {
      const project = requireProject(db, options.cwd ?? process.cwd());
      printAiResult(stopAi(db, project.id));
    });
  });

const mcp = program.command("mcp").description("Run the Chavess MCP server");

mcp.command("serve")
  .description("Start a stdio or HTTP MCP server exposing Chavess tools to AI agents")
  .option("--http", "Expose MCP through Streamable HTTP instead of stdio", false)
  .option("--host <host>", "HTTP host", DEFAULT_MCP_HTTP_HOST)
  .option("--port <port>", "HTTP port", (value) => Number(value), DEFAULT_MCP_HTTP_PORT)
  .option("--path <path>", "HTTP path", DEFAULT_MCP_HTTP_PATH)
  .option("--api-key <key>", "Bearer token or x-api-key expected by the HTTP server")
  .option("--stateless", "Run HTTP MCP without sessions and prefer JSON responses", false)
  .option("--json-response", "Return JSON HTTP responses instead of SSE streams", false)
  .option("--allowed-host <host>", "Allow a Host header value for the HTTP server", collectOption, [])
  .action(async (options: {
    http?: boolean;
    host: string;
    port: number;
    path: string;
    apiKey?: string;
    stateless?: boolean;
    jsonResponse?: boolean;
    allowedHost?: string[];
  }) => {
    if (options.http) {
      const resolvedApiKey = options.apiKey ?? process.env.CHAVESS_MCP_API_KEY;
      const httpOptions = {
        dbPath: rootOptions().db,
        host: options.host,
        port: options.port,
        path: options.path,
        ...(resolvedApiKey ? { apiKey: resolvedApiKey } : {}),
        ...(options.stateless ? { stateless: true } : {}),
        ...(options.jsonResponse ? { jsonResponse: true } : {}),
        ...(options.allowedHost && options.allowedHost.length > 0 ? { allowedHosts: options.allowedHost } : {}),
      };
      const started = await startChavessMcpHttpServer(httpOptions);
      console.log(`Chavess MCP HTTP listening at ${started.url}`);
      console.log(`Health: ${started.url}/health`);
      if (resolvedApiKey) {
        console.log("Auth: bearer token or x-api-key required");
      }
      return;
    }

    await startChavessMcpServer({ dbPath: rootOptions().db });
  });

const daemon = program.command("daemon").description("Run the local Chavess daemon");

daemon
  .command("start")
  .option("--cwd <path>", "Project directory", process.cwd())
  .option("--host <host>", "Host", "127.0.0.1")
  .option("--port <port>", "Port", (value) => Number(value), DEFAULT_DAEMON_PORT)
  .action(async (options: CwdOption & { host: string; port: number }) => {
    const server = await startServer({
      cwd: options.cwd ?? process.cwd(),
      host: options.host,
      port: options.port,
      dbPath: rootOptions().db,
    });
    console.log(`Chavess daemon listening at ${server.url}`);
  });

async function main() {
  await program.parseAsync();
}

function applyModeOption(db: ChavessDb, projectId: string, mode?: string): void {
  if (!mode) {
    return;
  }
  const parsed = assertAiMode(mode);
  db.upsertAiSettings({
    projectId,
    mode: parsed,
    requireApproval: parsed !== "autonomous",
    allowExecution: parsed === "autonomous",
  });
}

function printAiResult(result: AiOrchestratorResult): void {
  console.log(`AI mode: ${result.mode}`);
  console.log(`Status: ${result.blocked ? "blocked" : result.executed ? "executed" : "pending"}`);
  console.log(result.message);
  if (result.action) {
    console.log(`Approval: ${result.action.id}`);
    console.log(`Risk: ${result.action.risk}`);
  }
  if (result.data) {
    console.log(JSON.stringify(result.data, null, 2));
  }
}

function rootOptions(): { db: string } {
  return program.opts() as { db: string };
}

function withDb<T>(fn: (db: ChavessDb) => T): T {
  const db = new ChavessDb(rootOptions().db);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

async function withDbAsync<T>(fn: (db: ChavessDb) => Promise<T>): Promise<T> {
  const db = new ChavessDb(rootOptions().db);
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
