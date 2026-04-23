import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Root } from "@modelcontextprotocol/server";
import { ChavessDb, resolveChavessDbPath } from "@chavess/db";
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
  assertAdapterType,
  assertAgentRole,
  CHAVESS_DIR,
  nowIso,
  truncateForLog,
  type AdapterType,
  type AgentRole,
  type Project,
} from "@chavess/shared";

export interface ChavessMcpRuntime {
  dbPath: string;
  repoRoot: string;
}

export interface ProjectLocator {
  cwd?: string | undefined;
  projectId?: string | undefined;
}

export interface CliInvocation {
  argv: string[];
  supportsCwd: boolean;
}

export interface CliInvocationResult {
  argv: string[];
  cwd: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  finishedAt: string;
}

type ProjectInitResult = {
  project: Project;
  chavessDir: string;
  projectName: string;
};

export function createRuntime(options: { dbPath?: string; repoRoot?: string } = {}): ChavessMcpRuntime {
  return {
    dbPath: options.dbPath ?? resolveChavessDbPath(),
    repoRoot: options.repoRoot ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../.."),
  };
}

export function listRegisteredProjects(runtime: ChavessMcpRuntime): Project[] {
  return withDb(runtime, (db) => db.listProjects());
}

export function getProjectDashboard(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator,
  roots: Root[] = [],
) {
  return withDb(runtime, (db) => {
    const project = resolveRegisteredProject(db, locator, roots);
    return db.getDashboard(project.id);
  });
}

export function initializeProject(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & {
    name?: string | undefined;
    description?: string | undefined;
    force?: boolean | undefined;
  },
  roots: Root[] = [],
): ProjectInitResult {
  return withDb(runtime, (db) => {
    const cwd = resolveProjectCwd(db, locator, roots);
    const result = registerCurrentProject(db, {
      cwd,
      ...(locator.name ? { name: locator.name } : {}),
      ...(locator.description ? { description: locator.description } : {}),
      ...(locator.force !== undefined ? { force: locator.force } : {}),
    });
    return {
      project: result.project,
      chavessDir: result.chavessDir,
      projectName: result.projectName,
    };
  });
}

export function auditProjectAction(runtime: ChavessMcpRuntime, locator: ProjectLocator, roots: Root[] = []) {
  return withDb(runtime, (db) => {
    const cwd = resolveProjectCwd(db, locator, roots);
    const registered = db.getProjectByCwd(cwd);
    return {
      registeredProjectId: registered?.id ?? null,
      audit: auditProject(cwd),
    };
  });
}

export function listMissionsAction(runtime: ChavessMcpRuntime, locator: ProjectLocator, roots: Root[] = []) {
  return withDb(runtime, (db) => {
    const project = resolveRegisteredProject(db, locator, roots);
    return db.listMissions(project.id);
  });
}

export function createMissionAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & { title: string; objective: string },
  roots: Root[] = [],
) {
  return withDb(runtime, (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return createMission(db, cwd, locator.title, locator.objective);
  });
}

export function listTasksAction(runtime: ChavessMcpRuntime, locator: ProjectLocator, roots: Root[] = []) {
  return withDb(runtime, (db) => {
    const project = resolveRegisteredProject(db, locator, roots);
    return db.listTasks(project.id);
  });
}

export function createTaskAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & {
    title: string;
    missionIdentifier?: string | undefined;
    assigneeRole?: AgentRole | undefined;
    body?: string | undefined;
  },
  roots: Root[] = [],
) {
  return withDb(runtime, (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return createTask(db, cwd, locator.title, {
      ...(locator.missionIdentifier ? { missionIdentifier: locator.missionIdentifier } : {}),
      ...(locator.assigneeRole ? { assigneeRole: locator.assigneeRole } : {}),
      ...(locator.body ? { body: locator.body } : {}),
    });
  });
}

export function planTasksAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & { missionIdentifier?: string | undefined },
  roots: Root[] = [],
) {
  return withDb(runtime, (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return planNextTask(db, cwd, locator.missionIdentifier);
  });
}

export async function runTaskAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & {
    taskIdentifier: string;
    adapter?: AdapterType | undefined;
    agentRole?: AgentRole | undefined;
    command?: string | undefined;
  },
  roots: Root[] = [],
) {
  return await withDbAsync(runtime, async (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return await runTask(db, {
      cwd,
      taskIdentifier: locator.taskIdentifier,
      ...(locator.adapter ? { adapter: locator.adapter } : {}),
      ...(locator.agentRole ? { agentRole: locator.agentRole } : {}),
      ...(locator.command ? { command: locator.command } : {}),
    });
  });
}

export async function runGatesAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & { taskIdentifier?: string | undefined },
  roots: Root[] = [],
) {
  return await withDbAsync(runtime, async (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return await runGates(db, cwd, locator.taskIdentifier);
  });
}

export function evaluateTaskAction(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator & { taskIdentifier: string },
  roots: Root[] = [],
) {
  return withDb(runtime, (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return evaluateTask(db, cwd, locator.taskIdentifier);
  });
}

export function syncMemoryAction(runtime: ChavessMcpRuntime, locator: ProjectLocator, roots: Root[] = []) {
  return withDb(runtime, (db) => {
    const cwd = resolveRegisteredProject(db, locator, roots).cwd;
    return syncMemory(db, cwd);
  });
}

export function listWorkspaceRoots(roots: Root[]): Array<{ uri: string; name: string | null; path: string | null }> {
  return roots.map((root) => ({
    uri: root.uri,
    name: root.name ?? null,
    path: root.uri.startsWith("file://") ? fileURLToPath(root.uri) : null,
  }));
}

export function readProjectContractDocument(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator,
  doc: "agents" | "progress" | "learnings",
  roots: Root[] = [],
): { uri: string; text: string } {
  return withDb(runtime, (db) => {
    const project = resolveRegisteredProject(db, locator, roots);
    const filePath = resolveContractDocumentPath(project.cwd, doc);
    if (!existsSync(filePath)) {
      throw new Error(`Contract document not found: ${filePath}`);
    }
    return {
      uri: pathToFileURL(filePath).href,
      text: readFileSync(filePath, "utf8"),
    };
  });
}

export function classifyCliInvocation(argv: string[]): CliInvocation {
  if (argv.length === 0) {
    throw new Error("argv must include at least one Chavess subcommand.");
  }
  if (argv.includes("--db")) {
    throw new Error("Passing --db is not allowed through the MCP CLI wrapper.");
  }

  const [first, second] = argv;
  if (first === "init" || first === "audit" || first === "plan" || first === "run" || first === "gates" || first === "evaluate") {
    return { argv, supportsCwd: true };
  }
  if (first === "mission" && (second === "create" || second === "list")) {
    return { argv, supportsCwd: true };
  }
  if (first === "task" && (second === "create" || second === "list")) {
    return { argv, supportsCwd: true };
  }
  if (first === "memory" && second === "sync") {
    return { argv, supportsCwd: true };
  }
  if (first === "ai" && (second === "mode" || second === "models" || second === "chat" || second === "approvals" || second === "stop")) {
    return { argv, supportsCwd: true };
  }
  if (first === "ai" && (second === "approve" || second === "reject")) {
    return { argv, supportsCwd: false };
  }
  throw new Error(`Unsupported or unsafe Chavess CLI invocation: ${argv.join(" ")}`);
}

export async function invokeChavessCli(
  runtime: ChavessMcpRuntime,
  locator: ProjectLocator,
  argv: string[],
  roots: Root[] = [],
): Promise<CliInvocationResult> {
  const classified = classifyCliInvocation(argv);
  const cwd = classified.supportsCwd ? withDb(runtime, (db) => resolveProjectCwd(db, locator, roots)) : runtime.repoRoot;
  const finalArgv = ["--db", runtime.dbPath, ...classified.argv];
  if (classified.supportsCwd && !hasFlag(finalArgv, "--cwd")) {
    finalArgv.push("--cwd", cwd);
  }

  const tsxCli = join(runtime.repoRoot, "node_modules", "tsx", "dist", "cli.mjs");
  const chavessCli = join(runtime.repoRoot, "cli", "src", "index.ts");
  if (!existsSync(tsxCli) || !existsSync(chavessCli)) {
    throw new Error("Chavess CLI runtime dependencies are missing. Run `pnpm install` in the repo root.");
  }

  const startedAt = nowIso();
  return await new Promise<CliInvocationResult>((resolvePromise) => {
    const child = spawn(process.execPath, [tsxCli, chavessCli, ...finalArgv], {
      cwd: runtime.repoRoot,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      stderr += `${error.message}\n`;
    });
    child.on("close", (exitCode) => {
      resolvePromise({
        argv: finalArgv,
        cwd,
        exitCode,
        stdout: truncateForLog(stdout),
        stderr: truncateForLog(stderr),
        startedAt,
        finishedAt: nowIso(),
      });
    });
  });
}

export function resolveProjectResourceList(runtime: ChavessMcpRuntime) {
  return withDb(runtime, (db) => {
    return db.listProjects().flatMap((project) => [
      {
        uri: `chavess://project/${project.id}/dashboard`,
        name: `${project.name} Dashboard`,
      },
      {
        uri: `chavess://project/${project.id}/contract/agents`,
        name: `${project.name} AGENTS.md`,
      },
      {
        uri: `chavess://project/${project.id}/contract/progress`,
        name: `${project.name} progress.md`,
      },
      {
        uri: `chavess://project/${project.id}/contract/learnings`,
        name: `${project.name} LEARNINGS.md`,
      },
    ]);
  });
}

function withDb<T>(runtime: ChavessMcpRuntime, fn: (db: ChavessDb) => T): T {
  const db = new ChavessDb(runtime.dbPath);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

async function withDbAsync<T>(runtime: ChavessMcpRuntime, fn: (db: ChavessDb) => Promise<T>): Promise<T> {
  const db = new ChavessDb(runtime.dbPath);
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

function resolveProjectCwd(db: ChavessDb, locator: ProjectLocator, roots: Root[]): string {
  if (locator.projectId) {
    return db.getProject(locator.projectId).cwd;
  }
  if (locator.cwd?.trim()) {
    return resolve(locator.cwd.trim());
  }
  const rootPath = singleRootPath(roots);
  if (rootPath) {
    return rootPath;
  }
  const projects = db.listProjects();
  if (projects.length === 1) {
    return projects[0]!.cwd;
  }
  throw new Error("Provide `cwd` or `projectId`. If the client exposes a single workspace root, it can be omitted.");
}

function resolveRegisteredProject(db: ChavessDb, locator: ProjectLocator, roots: Root[]): Project {
  if (locator.projectId) {
    return db.getProject(locator.projectId);
  }
  const cwd = resolveProjectCwd(db, locator, roots);
  return requireProject(db, cwd);
}

function resolveContractDocumentPath(
  cwd: string,
  doc: "agents" | "progress" | "learnings",
): string {
  if (doc === "agents") {
    return join(cwd, CHAVESS_DIR, "AGENTS.md");
  }
  if (doc === "progress") {
    return join(cwd, CHAVESS_DIR, "progress.md");
  }
  return join(cwd, CHAVESS_DIR, "memory", "LEARNINGS.md");
}

function singleRootPath(roots: Root[]): string | null {
  const fileRoots = roots.filter((root) => root.uri.startsWith("file://"));
  if (fileRoots.length !== 1) {
    return null;
  }
  return fileURLToPath(fileRoots[0]!.uri);
}

function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}

export function parseAgentRole(value: string | undefined): AgentRole | undefined {
  return value ? assertAgentRole(value) : undefined;
}

export function parseAdapterType(value: string | undefined): AdapterType | undefined {
  return value ? assertAdapterType(value) : undefined;
}
