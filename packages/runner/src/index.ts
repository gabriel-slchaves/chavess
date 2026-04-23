import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { ChavessDb, defaultGateCommands, type RecordGateInput } from "@chavess/db";
import {
  assertAdapterType,
  assertAgentRole,
  CHAVESS_DIR,
  type AdapterType,
  type AgentRole,
  type ChavessConfig,
  formatIdentifier,
  type GateCommand,
  nowIso,
  slugify,
  type Task,
  truncateForLog,
} from "@chavess/shared";

export interface EnsureProjectOptions {
  cwd: string;
  name?: string;
  description?: string;
  force?: boolean;
}

export interface AuditResult {
  cwd: string;
  hasChavess: boolean;
  detectedStack: string[];
  qualityGates: GateCommand[];
  files: {
    hasPackageJson: boolean;
    hasTsconfig: boolean;
    hasTests: boolean;
    hasGitHubActions: boolean;
  };
  migrationRisk: "BAIXO" | "MEDIO" | "ALTO";
  gaps: string[];
}

export interface CommandResult {
  command: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  finishedAt: string;
}

export interface RunTaskOptions {
  cwd: string;
  taskIdentifier: string;
  adapter?: AdapterType;
  agentRole?: AgentRole;
  command?: string;
}

export interface GateRunSummary {
  task: Task | null;
  results: RecordGateInput[];
}

export interface EvaluationSummary {
  task: Task;
  passed: boolean;
  gateCount: number;
  failedGates: string[];
  status: "done" | "blocked";
}

export function ensureChavessProject(options: EnsureProjectOptions): {
  projectName: string;
  chavessDir: string;
  config: ChavessConfig;
} {
  const cwd = resolve(options.cwd);
  const projectName = options.name?.trim() || basename(cwd);
  const description =
    options.description?.trim() || `Projeto ${projectName} gerenciado pelo Chavess Engineering.`;
  const chavessDir = join(cwd, CHAVESS_DIR);
  const contextDir = join(chavessDir, "context");
  const tasksDir = join(chavessDir, "tasks");
  const memoryDir = join(chavessDir, "memory");
  const decisionsDir = join(memoryDir, "decisions");

  mkdirSync(contextDir, { recursive: true });
  mkdirSync(tasksDir, { recursive: true });
  mkdirSync(decisionsDir, { recursive: true });

  const config = inferConfig(cwd, projectName);
  writeIfMissing(join(chavessDir, "config.json"), `${JSON.stringify(config, null, 2)}\n`, options.force);
  writeIfMissing(join(chavessDir, "AGENTS.md"), agentsTemplate(projectName, description), options.force);
  writeIfMissing(join(chavessDir, "progress.md"), progressTemplate(projectName, description), options.force);
  writeIfMissing(join(chavessDir, "init.sh"), initTemplate(projectName), options.force);
  writeIfMissing(join(contextDir, "product.md"), productTemplate(projectName, description), options.force);
  writeIfMissing(join(contextDir, "architecture.md"), architectureTemplate(projectName), options.force);
  writeIfMissing(join(memoryDir, "LEARNINGS.md"), learningsTemplate(projectName), options.force);

  return { projectName, chavessDir, config };
}

export function registerCurrentProject(db: ChavessDb, options: EnsureProjectOptions) {
  const ensured = ensureChavessProject(options);
  const project = db.upsertProject({
    cwd: options.cwd,
    name: ensured.projectName,
    description: options.description ?? "",
  });
  return { ...ensured, project };
}

export function auditProject(cwdInput: string): AuditResult {
  const cwd = resolve(cwdInput);
  const packageJsonPath = join(cwd, "package.json");
  const hasPackageJson = existsSync(packageJsonPath);
  const hasTsconfig = existsSync(join(cwd, "tsconfig.json")) || existsSync(join(cwd, "tsconfig.base.json"));
  const hasTests = existsSync(join(cwd, "tests")) || findFileByName(cwd, ".test.ts") || findFileByName(cwd, ".spec.ts");
  const hasGitHubActions = existsSync(join(cwd, ".github", "workflows"));
  const detectedStack: string[] = [];
  const gaps: string[] = [];
  let qualityGates = defaultGateCommands();

  if (hasPackageJson) {
    detectedStack.push("Node.js");
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = {
      ...(packageJson.dependencies ?? {}),
      ...(packageJson.devDependencies ?? {}),
    };
    if ("typescript" in deps || hasTsconfig) {
      detectedStack.push("TypeScript");
    }
    if ("react" in deps) {
      detectedStack.push("React");
    }
    qualityGates = inferGatesFromPackageScripts(packageJson.scripts ?? {});
    if (!packageJson.scripts?.lint) {
      gaps.push("package.json nao define script de lint.");
    }
    if (!packageJson.scripts?.test) {
      gaps.push("package.json nao define script de teste.");
    }
    if (!packageJson.scripts?.typecheck && !packageJson.scripts?.["type-check"]) {
      gaps.push("package.json nao define script de typecheck.");
    }
  } else {
    gaps.push("Nenhum package.json detectado; gates serao minimos ate a stack ser declarada.");
  }

  if (!existsSync(join(cwd, CHAVESS_DIR))) {
    gaps.push("Diretorio .chavess ainda nao existe.");
  }
  if (!hasTests) {
    gaps.push("Nenhuma estrutura de testes detectada.");
  }
  if (!hasGitHubActions) {
    gaps.push("CI/CD nao detectado em .github/workflows.");
  }

  const score =
    Number(hasPackageJson) +
    Number(hasTsconfig) +
    Number(hasTests) +
    Number(hasGitHubActions) +
    Number(existsSync(join(cwd, CHAVESS_DIR)));
  const migrationRisk = score >= 4 ? "BAIXO" : score >= 2 ? "MEDIO" : "ALTO";

  return {
    cwd,
    hasChavess: existsSync(join(cwd, CHAVESS_DIR)),
    detectedStack,
    qualityGates,
    files: {
      hasPackageJson,
      hasTsconfig,
      hasTests: Boolean(hasTests),
      hasGitHubActions,
    },
    migrationRisk,
    gaps,
  };
}

export function loadConfig(cwdInput: string): ChavessConfig {
  const cwd = resolve(cwdInput);
  const configPath = join(cwd, CHAVESS_DIR, "config.json");
  if (!existsSync(configPath)) {
    return inferConfig(cwd, basename(cwd));
  }
  return JSON.parse(readFileSync(configPath, "utf8")) as ChavessConfig;
}

export function createMission(db: ChavessDb, cwdInput: string, title: string, objective: string) {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const existingCount = db.listMissions(project.id).length;
  const identifier = formatIdentifier("MISSION", existingCount + 1);
  const slug = slugify(title) || identifier.toLowerCase();
  const specPath = join(CHAVESS_DIR, "tasks", `${identifier.toLowerCase()}-${slug}.md`);
  writeIfMissing(join(cwd, specPath), missionTemplate(identifier, title, objective), false);
  const mission = db.createMission({
    projectId: project.id,
    identifier,
    title,
    objective,
    specPath,
    status: "planned",
  });
  appendProgress(cwd, `- [ ] ${identifier}: ${title} - PLANNED`);
  return mission;
}

export function createTask(
  db: ChavessDb,
  cwdInput: string,
  title: string,
  options: { missionIdentifier?: string; assigneeRole?: AgentRole; body?: string } = {},
) {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const mission = options.missionIdentifier
    ? db.getMissionByIdentifier(project.id, options.missionIdentifier)
    : db.listMissions(project.id).at(-1) ?? null;
  const existingCount = db.listTasks(project.id).length;
  const identifier = formatIdentifier("TASK", existingCount + 1);
  const slug = slugify(title) || identifier.toLowerCase();
  const specPath = join(CHAVESS_DIR, "tasks", `${identifier.toLowerCase()}-${slug}.md`);
  writeIfMissing(
    join(cwd, specPath),
    taskTemplate(identifier, mission?.identifier ?? "(sem missao)", title, options.body),
    false,
  );
  const task = db.createTask({
    projectId: project.id,
    missionId: mission?.id ?? null,
    identifier,
    title,
    assigneeRole: options.assigneeRole ?? "generator",
    specPath,
  });
  appendProgress(cwd, `- [ ] ${identifier}: ${title} - TODO`);
  return task;
}

export function planNextTask(db: ChavessDb, cwdInput: string, missionIdentifier?: string) {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const mission = missionIdentifier
    ? db.getMissionByIdentifier(project.id, missionIdentifier)
    : db.listMissions(project.id).at(-1) ?? null;
  if (!mission) {
    throw new Error("No mission found. Create one with `chavess mission create` first.");
  }
  const existing = db.listTasksForMission(project.id, mission.id);
  if (existing.length > 0) {
    return existing;
  }
  return [
    createTask(db, cwd, `Implementar primeira fatia de ${mission.title}`, {
      missionIdentifier: mission.identifier,
      body:
        `Implementar a menor fatia verificavel da missao "${mission.title}".\n\n` +
        "O Generator deve preservar o contrato .chavess, tocar no maximo 5 arquivos e preparar evidencia para o Evaluator.",
    }),
  ];
}

export async function runTask(db: ChavessDb, options: RunTaskOptions) {
  const cwd = resolve(options.cwd);
  const project = requireProject(db, cwd);
  const task = requireTask(db, project.id, options.taskIdentifier);
  const config = loadConfig(cwd);
  const adapter = options.adapter ?? config.defaultRun?.adapter ?? "process";
  const agentRole = options.agentRole ?? task.assigneeRole;
  assertAdapterType(adapter);
  assertAgentRole(agentRole);
  const command = resolveRunCommand(cwd, task, adapter, options.command ?? config.defaultRun?.command);
  const run = db.createRun({
    projectId: project.id,
    taskId: task.id,
    agentRole,
    adapter,
    command,
  });
  db.checkoutTask(task.id, run.id);
  const result = await executeCommand(command, cwd, buildRunEnv(cwd, task.identifier, run.id));
  const status = result.exitCode === 0 ? "passed" : "failed";
  const finished = db.finishRun({
    runId: run.id,
    status,
    exitCode: result.exitCode,
    stdout: truncateForLog(result.stdout),
    stderr: truncateForLog(result.stderr),
  });
  db.releaseTask(task.id, status === "passed" ? "in_review" : "blocked");
  return { run: finished, result };
}

export async function runGates(
  db: ChavessDb,
  cwdInput: string,
  taskIdentifier?: string,
): Promise<GateRunSummary> {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const task = taskIdentifier ? requireTask(db, project.id, taskIdentifier) : null;
  const config = loadConfig(cwd);
  const results: RecordGateInput[] = [];
  for (const gate of config.qualityGates) {
    const result = await executeCommand(gate.command, cwd, buildRunEnv(cwd, task?.identifier, null));
    results.push({
      projectId: project.id,
      taskId: task?.id ?? null,
      runId: null,
      name: gate.name,
      command: gate.command,
      status: result.exitCode === 0 ? "passed" : "failed",
      exitCode: result.exitCode,
      stdout: truncateForLog(result.stdout),
      stderr: truncateForLog(result.stderr),
      startedAt: result.startedAt,
      finishedAt: result.finishedAt,
    });
  }
  for (const result of results) {
    db.recordGate(result);
  }
  return { task, results };
}

export function evaluateTask(
  db: ChavessDb,
  cwdInput: string,
  taskIdentifier: string,
): EvaluationSummary {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const task = requireTask(db, project.id, taskIdentifier);
  const gates = db.latestGatesForTask(task.id);
  const failedGates = gates.filter((gate) => gate.status !== "passed").map((gate) => gate.name);
  const passed = gates.length > 0 && failedGates.length === 0;
  const status = passed ? "done" : "blocked";
  const updatedTask = db.releaseTask(task.id, status);
  appendProgress(
    cwd,
    `- [${passed ? "x" : " "}] ${updatedTask.identifier}: Evaluator ${passed ? "PASS" : "FAIL"} (${gates.length} gates)`,
  );
  return {
    task: updatedTask,
    passed,
    gateCount: gates.length,
    failedGates,
    status,
  };
}

export function syncMemory(db: ChavessDb, cwdInput: string) {
  const cwd = resolve(cwdInput);
  const project = requireProject(db, cwd);
  const memoryDir = join(cwd, CHAVESS_DIR, "memory");
  const learningsPath = join(memoryDir, "LEARNINGS.md");
  const synced = [];
  if (existsSync(learningsPath)) {
    synced.push(
      db.syncLearning({
        projectId: project.id,
        scope: "project",
        title: `${project.name} LEARNINGS`,
        sourcePath: learningsPath,
        body: readFileSync(learningsPath, "utf8"),
      }),
    );
  }
  const decisionsDir = join(memoryDir, "decisions");
  if (existsSync(decisionsDir)) {
    for (const file of readdirSync(decisionsDir)) {
      if (!file.endsWith(".md")) {
        continue;
      }
      const path = join(decisionsDir, file);
      synced.push(
        db.syncLearning({
          projectId: project.id,
          scope: "project",
          title: file.replace(/\.md$/, ""),
          sourcePath: path,
          body: readFileSync(path, "utf8"),
        }),
      );
    }
  }
  return synced;
}

export function requireProject(db: ChavessDb, cwdInput: string) {
  const cwd = resolve(cwdInput);
  const project = db.getProjectByCwd(cwd);
  if (!project) {
    throw new Error(`Project is not registered: ${cwd}. Run \`chavess init --cwd "${cwd}"\`.`);
  }
  return project;
}

function requireTask(db: ChavessDb, projectId: string, identifier: string) {
  const task = db.getTaskByIdentifier(projectId, identifier.toUpperCase());
  if (!task) {
    throw new Error(`Task not found: ${identifier}`);
  }
  return task;
}

function inferConfig(cwd: string, projectName: string): ChavessConfig {
  const packageJsonPath = join(cwd, "package.json");
  const qualityGates = existsSync(packageJsonPath)
    ? inferGatesFromPackageScripts(
        (JSON.parse(readFileSync(packageJsonPath, "utf8")) as { scripts?: Record<string, string> }).scripts ?? {},
      )
    : defaultGateCommands();
  return {
    version: 1,
    projectName,
    qualityGates,
    defaultRun: {
      adapter: "process",
    },
  };
}

function inferGatesFromPackageScripts(scripts: Record<string, string>): GateCommand[] {
  const gates: GateCommand[] = [];
  if (scripts.lint) {
    gates.push({ name: "lint", command: "npm run lint" });
  }
  if (scripts.typecheck) {
    gates.push({ name: "typecheck", command: "npm run typecheck" });
  } else if (scripts["type-check"]) {
    gates.push({ name: "type-check", command: "npm run type-check" });
  }
  if (scripts.test) {
    gates.push({ name: "test", command: "npm test" });
  }
  return gates.length > 0 ? gates : defaultGateCommands();
}

function resolveRunCommand(
  cwd: string,
  task: Task,
  adapter: AdapterType,
  configuredCommand?: string,
): string {
  if (configuredCommand?.trim()) {
    return configuredCommand
      .replaceAll("{task}", task.identifier)
      .replaceAll("{cwd}", cwd)
      .replaceAll("{spec}", join(cwd, task.specPath));
  }
  if (adapter === "codex_local") {
    const prompt = buildAgentContext(cwd, task);
    return `codex exec --skip-git-repo-check ${JSON.stringify(prompt)}`;
  }
  if (adapter === "claude_local") {
    throw new Error("claude_local adapter is planned but not implemented in the MVP.");
  }
  if (adapter === "opencode_local") {
    throw new Error("opencode_local adapter is planned but not implemented in the MVP.");
  }
  return `node -e "console.log('No process command configured for ${task.identifier}. Set .chavess/config.json defaultRun.command or pass --command.')"`;
}

function buildAgentContext(cwd: string, task: Task): string {
  const files = [
    join(cwd, CHAVESS_DIR, "AGENTS.md"),
    join(cwd, CHAVESS_DIR, "progress.md"),
    join(cwd, CHAVESS_DIR, "memory", "LEARNINGS.md"),
    join(cwd, task.specPath),
  ];
  const context = files
    .filter(existsSync)
    .map((file) => `# ${relative(cwd, file)}\n\n${readFileSync(file, "utf8")}`)
    .join("\n\n---\n\n");
  return `${context}\n\nExecute ${task.identifier}: ${task.title}`;
}

function executeCommand(command: string, cwd: string, env: NodeJS.ProcessEnv): Promise<CommandResult> {
  const startedAt = nowIso();
  return new Promise((resolvePromise) => {
    const child = spawn(command, {
      cwd,
      env,
      shell: true,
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
        command,
        exitCode,
        stdout,
        stderr,
        startedAt,
        finishedAt: nowIso(),
      });
    });
  });
}

function buildRunEnv(cwd: string, taskIdentifier: string | undefined, runId: string | null) {
  return {
    ...process.env,
    CHAVESS_CWD: cwd,
    CHAVESS_TASK_ID: taskIdentifier ?? "",
    CHAVESS_RUN_ID: runId ?? "",
  };
}

function writeIfMissing(path: string, content: string, force = false): void {
  mkdirSync(dirname(path), { recursive: true });
  if (!force && existsSync(path)) {
    return;
  }
  writeFileSync(path, content, "utf8");
}

function appendProgress(cwd: string, line: string): void {
  const progressPath = join(cwd, CHAVESS_DIR, "progress.md");
  if (!existsSync(progressPath)) {
    return;
  }
  const current = readFileSync(progressPath, "utf8");
  writeFileSync(progressPath, `${current.trimEnd()}\n${line}\n`, "utf8");
}

function findFileByName(cwd: string, suffix: string, depth = 0): boolean {
  if (depth > 4 || !existsSync(cwd)) {
    return false;
  }
  for (const entry of readdirSync(cwd)) {
    if (entry === "node_modules" || entry === ".git" || entry === "dist") {
      continue;
    }
    const path = join(cwd, entry);
    const stat = statSync(path);
    if (stat.isFile() && entry.endsWith(suffix)) {
      return true;
    }
    if (stat.isDirectory() && findFileByName(path, suffix, depth + 1)) {
      return true;
    }
  }
  return false;
}

function agentsTemplate(projectName: string, description: string): string {
  return `# AGENTS.md - ${projectName}
Gerado pelo Chavess Engineering em: ${nowIso()}

## Identidade do projeto
- Descricao: ${description}
- Harness: Chavess Engineering
- Diretorio de contrato: .chavess/
- Convencao de commits: conventional commits com referencia a task quando aplicavel

## Papeis de agente
- Planner: decompoe missoes em tasks atomicas.
- Generator: implementa uma task por vez.
- Evaluator: valida diff, gates, contratos e comportamento real.
- Fix Agent: corrige falhas cirurgicas indicadas pelo Evaluator.
- Review Agent: identifica divida tecnica e alimenta memoria longa.

## Fronteiras inviolaveis
- Uma task nao deve tocar mais de 5 arquivos sem voltar ao Planner.
- Quem implementa nao avalia a propria task.
- Nenhum trabalho e DONE sem gates registrados.
- Erros recorrentes devem virar entradas em .chavess/memory/LEARNINGS.md.

## Quality gates
Os comandos ativos vivem em .chavess/config.json.

## Contexto de sessao - ler sempre
1. Leia .chavess/progress.md.
2. Leia .chavess/memory/LEARNINGS.md.
3. Leia a task em .chavess/tasks/.
4. Ao terminar, atualize estado via CLI/API Chavess.
`;
}

function progressTemplate(projectName: string, description: string): string {
  return `# Progress - ${projectName}

## Status geral
- Projeto: ${description}
- Criado em: ${nowIso()}
- Status: SETUP

## Checklist operacional
- [x] Contrato .chavess criado
- [ ] Primeira missao registrada
- [ ] Primeira task planejada
- [ ] Primeiro gate executado

## Decisoes tomadas
- ${nowIso()} Chavess usa SQLite como fonte operacional e .chavess como contrato portatil.

## Bloqueios ativos
- (nenhum)

## Contexto para proxima sessao
Execute \`chavess audit\`, crie uma missao com \`chavess mission create\` e rode \`chavess plan\`.
`;
}

function productTemplate(projectName: string, description: string): string {
  return `# Produto - ${projectName}

${description}

## Objetivo
Manter o desenvolvimento administrado por missoes, tasks atomicas, gates e memoria persistente.
`;
}

function architectureTemplate(projectName: string): string {
  return `# Arquitetura - ${projectName}

Este arquivo descreve a arquitetura real do projeto. Atualize conforme o sistema evolui.

## Estado inicial
Projeto registrado no Chavess Engineering. O inventario tecnico detalhado deve ser produzido por \`chavess audit\`.
`;
}

function learningsTemplate(projectName: string): string {
  return `# LEARNINGS.md - ${projectName}

## Padroes de erro ja cometidos
(nenhum registrado ainda)

## Padroes de sucesso
(nenhum registrado ainda)

## Decisoes arquiteturais
- ${nowIso()} Memoria longa do projeto vive em .chavess/memory e e indexada no SQLite pelo comando \`chavess memory sync\`.
`;
}

function initTemplate(projectName: string): string {
  return `#!/bin/sh
set -e

echo "=== CHAVESS BOOTSTRAP: ${projectName} ==="
cat .chavess/AGENTS.md
echo ""
cat .chavess/progress.md
echo ""
cat .chavess/memory/LEARNINGS.md
echo ""
echo "=== QUALITY GATES CONFIG ==="
cat .chavess/config.json
`;
}

function missionTemplate(identifier: string, title: string, objective: string): string {
  return `# ${identifier}: ${title}
Criada em: ${nowIso()}

## Objetivo
${objective}

## Definition of Done
- [ ] Objetivo verificavel concluido
- [ ] Tasks atomicas concluidas
- [ ] Quality gates registrados e passando
- [ ] progress.md atualizado
- [ ] LEARNINGS.md atualizado se houver novo padrao

## Fora do escopo
- Reescrever partes nao relacionadas do projeto
`;
}

function taskTemplate(identifier: string, missionIdentifier: string, title: string, body?: string): string {
  return `# ${identifier}: ${title}
Parte da missao: ${missionIdentifier}

## O que implementar
${body ?? "Descrever a menor mudanca verificavel para esta task antes de executar."}

## Criterios de aceite
- [ ] Implementacao concluida
- [ ] Gates executados com \`chavess gates ${identifier}\`
- [ ] Evaluator executado com \`chavess evaluate ${identifier}\`

## Budget estimado
- Arquivos: ate 5
- Complexidade: baixa/media
`;
}
