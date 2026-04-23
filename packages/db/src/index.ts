import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  CHAVESS_HOME_ENV,
  type AgentRole,
  type AiActionKind,
  type AiActionRequest,
  type AiActionStatus,
  type AiChatSession,
  type AiCommandRiskLevel,
  type AiEvent,
  type AiMessage,
  type AiMessageRole,
  type AiMode,
  type AiModel,
  type AiModelRole,
  type AiSettings,
  type AdapterType,
  type ApiKeyProvider,
  type Artifact,
  type AuthUser,
  type GateCommand,
  type GateResult,
  type Learning,
  type LearningScope,
  type Mission,
  type MissionStatus,
  nowIso,
  type Project,
  type ProjectDashboard,
  type Run,
  type RunStatus,
  type Task,
  type TaskStatus,
  type UserApiKey,
} from "@chavess/shared";

type SqlRow = Record<string, unknown>;

export interface UpsertProjectInput {
  cwd: string;
  name: string;
  description?: string;
}

export interface CreateMissionInput {
  projectId: string;
  identifier: string;
  title: string;
  objective: string;
  specPath: string;
  status?: MissionStatus;
}

export interface CreateTaskInput {
  projectId: string;
  missionId?: string | null;
  identifier: string;
  title: string;
  assigneeRole?: AgentRole;
  specPath: string;
  status?: TaskStatus;
}

export interface CreateRunInput {
  projectId: string;
  taskId?: string | null;
  agentRole: AgentRole;
  adapter: AdapterType;
  command: string;
  status?: RunStatus;
}

export interface FinishRunInput {
  runId: string;
  status: RunStatus;
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export interface RecordGateInput {
  projectId: string;
  taskId?: string | null;
  runId?: string | null;
  name: string;
  command: string;
  status: "passed" | "failed" | "skipped";
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  finishedAt: string;
}

export interface SyncLearningInput {
  projectId?: string | null;
  scope: LearningScope;
  title: string;
  sourcePath: string;
  body: string;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: string;
}

export interface SaveUserApiKeyInput {
  userId: string;
  provider: ApiKeyProvider;
  encryptedKey: string;
}

export interface UpsertAiSettingsInput {
  projectId: string;
  mode?: AiMode;
  requireApproval?: boolean;
  allowExecution?: boolean;
}

export interface UpsertAiModelInput {
  projectId: string;
  provider: ApiKeyProvider;
  model: string;
  role: AiModelRole;
  enabled?: boolean;
}

export interface CreateAiChatSessionInput {
  projectId: string;
  taskId?: string | null;
  title?: string;
}

export interface CreateAiMessageInput {
  sessionId: string;
  role: AiMessageRole;
  content: string;
  model?: string | null;
}

export interface CreateAiActionRequestInput {
  projectId: string;
  taskId?: string | null;
  kind: AiActionKind;
  status?: AiActionStatus;
  risk: AiCommandRiskLevel;
  title: string;
  payload: Record<string, unknown>;
  decisionReason?: string;
}

export interface RecordAiEventInput {
  projectId: string;
  taskId?: string | null;
  type: string;
  actor: "system" | "user" | "ai";
  summary: string;
  payload?: Record<string, unknown>;
}

export function resolveChavessHome(): string {
  const configured = process.env[CHAVESS_HOME_ENV];
  return configured ? resolve(configured) : join(homedir(), ".chavess");
}

export function resolveChavessDbPath(): string {
  return join(resolveChavessHome(), "chavess.db");
}

export class ChavessDb {
  private readonly db: DatabaseSync;

  constructor(dbPath = resolveChavessDbPath()) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.migrate();
  }

  close(): void {
    this.db.close();
  }

  upsertProject(input: UpsertProjectInput): Project {
    const now = nowIso();
    const cwd = resolve(input.cwd);
    const existing = this.getProjectByCwd(cwd);
    if (existing) {
      this.db
        .prepare("UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE id = ?")
        .run(input.name, input.description ?? existing.description, now, existing.id);
      return this.getProject(existing.id);
    }

    const id = randomUUID();
    this.db
      .prepare(
        "INSERT INTO projects (id, name, cwd, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, input.name, cwd, input.description ?? "", now, now);
    return this.getProject(id);
  }

  listProjects(): Project[] {
    return this.db.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all().map(mapProject);
  }

  getProject(id: string): Project {
    const row = this.db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Project not found: ${id}`);
    }
    return mapProject(row as SqlRow);
  }

  getProjectByCwd(cwd: string): Project | null {
    const row = this.db.prepare("SELECT * FROM projects WHERE cwd = ?").get(resolve(cwd));
    return row ? mapProject(row as SqlRow) : null;
  }

  createMission(input: CreateMissionInput): Mission {
    const existing = this.db
      .prepare("SELECT * FROM missions WHERE project_id = ? AND identifier = ?")
      .get(input.projectId, input.identifier);
    if (existing) {
      return mapMission(existing as SqlRow);
    }

    const now = nowIso();
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO missions
          (id, project_id, identifier, title, objective, status, spec_path, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.identifier,
        input.title,
        input.objective,
        input.status ?? "planned",
        input.specPath,
        now,
        now,
      );
    return this.getMission(id);
  }

  listMissions(projectId: string): Mission[] {
    return this.db
      .prepare("SELECT * FROM missions WHERE project_id = ? ORDER BY identifier")
      .all(projectId)
      .map(mapMission);
  }

  getMission(id: string): Mission {
    const row = this.db.prepare("SELECT * FROM missions WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Mission not found: ${id}`);
    }
    return mapMission(row as SqlRow);
  }

  getMissionByIdentifier(projectId: string, identifier: string): Mission | null {
    const row = this.db
      .prepare("SELECT * FROM missions WHERE project_id = ? AND identifier = ?")
      .get(projectId, identifier);
    return row ? mapMission(row as SqlRow) : null;
  }

  createTask(input: CreateTaskInput): Task {
    const existing = this.db
      .prepare("SELECT * FROM tasks WHERE project_id = ? AND identifier = ?")
      .get(input.projectId, input.identifier);
    if (existing) {
      return mapTask(existing as SqlRow);
    }

    const now = nowIso();
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO tasks
          (id, project_id, mission_id, identifier, title, status, assignee_role, spec_path, checkout_run_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.missionId ?? null,
        input.identifier,
        input.title,
        input.status ?? "todo",
        input.assigneeRole ?? "generator",
        input.specPath,
        now,
        now,
      );
    return this.getTask(id);
  }

  listTasks(projectId: string): Task[] {
    return this.db
      .prepare("SELECT * FROM tasks WHERE project_id = ? ORDER BY identifier")
      .all(projectId)
      .map(mapTask);
  }

  listTasksForMission(projectId: string, missionId: string): Task[] {
    return this.db
      .prepare("SELECT * FROM tasks WHERE project_id = ? AND mission_id = ? ORDER BY identifier")
      .all(projectId, missionId)
      .map(mapTask);
  }

  getTask(id: string): Task {
    const row = this.db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Task not found: ${id}`);
    }
    return mapTask(row as SqlRow);
  }

  getTaskByIdentifier(projectId: string, identifier: string): Task | null {
    const row = this.db
      .prepare("SELECT * FROM tasks WHERE project_id = ? AND identifier = ?")
      .get(projectId, identifier);
    return row ? mapTask(row as SqlRow) : null;
  }

  checkoutTask(taskId: string, runId: string): Task {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const task = this.getTask(taskId);
      if (task.checkoutRunId && task.checkoutRunId !== runId) {
        throw new Error(`Task ${task.identifier} is already checked out by run ${task.checkoutRunId}`);
      }
      if (task.status === "done" || task.status === "cancelled") {
        throw new Error(`Task ${task.identifier} is terminal: ${task.status}`);
      }
      this.db
        .prepare("UPDATE tasks SET status = 'in_progress', checkout_run_id = ?, updated_at = ? WHERE id = ?")
        .run(runId, nowIso(), taskId);
      this.db.exec("COMMIT");
      return this.getTask(taskId);
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  releaseTask(taskId: string, status: TaskStatus): Task {
    this.db
      .prepare("UPDATE tasks SET status = ?, checkout_run_id = NULL, updated_at = ? WHERE id = ?")
      .run(status, nowIso(), taskId);
    return this.getTask(taskId);
  }

  createRun(input: CreateRunInput): Run {
    const now = nowIso();
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO runs
          (id, project_id, task_id, agent_role, adapter, command, status, started_at, finished_at, exit_code, stdout, stderr)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, '', '')`,
      )
      .run(
        id,
        input.projectId,
        input.taskId ?? null,
        input.agentRole,
        input.adapter,
        input.command,
        input.status ?? "running",
        now,
      );
    return this.getRun(id);
  }

  finishRun(input: FinishRunInput): Run {
    this.db
      .prepare("UPDATE runs SET status = ?, finished_at = ?, exit_code = ?, stdout = ?, stderr = ? WHERE id = ?")
      .run(input.status, nowIso(), input.exitCode, input.stdout, input.stderr, input.runId);
    return this.getRun(input.runId);
  }

  getRun(id: string): Run {
    const row = this.db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Run not found: ${id}`);
    }
    return mapRun(row as SqlRow);
  }

  listRuns(projectId: string, limit = 20): Run[] {
    return this.db
      .prepare("SELECT * FROM runs WHERE project_id = ? ORDER BY started_at DESC LIMIT ?")
      .all(projectId, limit)
      .map(mapRun);
  }

  recordGate(input: RecordGateInput): GateResult {
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO gate_results
          (id, project_id, task_id, run_id, name, command, status, exit_code, stdout, stderr, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.taskId ?? null,
        input.runId ?? null,
        input.name,
        input.command,
        input.status,
        input.exitCode,
        input.stdout,
        input.stderr,
        input.startedAt,
        input.finishedAt,
      );
    return this.getGate(id);
  }

  getGate(id: string): GateResult {
    const row = this.db.prepare("SELECT * FROM gate_results WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Gate result not found: ${id}`);
    }
    return mapGate(row as SqlRow);
  }

  listGates(projectId: string, limit = 50): GateResult[] {
    return this.db
      .prepare("SELECT * FROM gate_results WHERE project_id = ? ORDER BY started_at DESC LIMIT ?")
      .all(projectId, limit)
      .map(mapGate);
  }

  latestGatesForTask(taskId: string): GateResult[] {
    return this.db
      .prepare(
        `SELECT g.*
         FROM gate_results g
         JOIN (
           SELECT name, MAX(started_at) AS latest_started_at
           FROM gate_results
           WHERE task_id = ?
           GROUP BY name
         ) latest ON latest.name = g.name AND latest.latest_started_at = g.started_at
         WHERE g.task_id = ?
         ORDER BY g.name`,
      )
      .all(taskId, taskId)
      .map(mapGate);
  }

  syncLearning(input: SyncLearningInput): Learning {
    const now = nowIso();
    const existing = this.db
      .prepare("SELECT * FROM learnings WHERE source_path = ? AND scope = ?")
      .get(input.sourcePath, input.scope);
    if (existing) {
      const row = existing as SqlRow;
      this.db
        .prepare("UPDATE learnings SET title = ?, body = ?, updated_at = ?, project_id = ? WHERE id = ?")
        .run(input.title, input.body, now, input.projectId ?? null, String(row.id));
      return this.getLearning(String(row.id));
    }

    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO learnings
          (id, project_id, scope, title, source_path, body, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.projectId ?? null, input.scope, input.title, input.sourcePath, input.body, now, now);
    return this.getLearning(id);
  }

  getLearning(id: string): Learning {
    const row = this.db.prepare("SELECT * FROM learnings WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`Learning not found: ${id}`);
    }
    return mapLearning(row as SqlRow);
  }

  listLearnings(projectId?: string): Learning[] {
    const rows = projectId
      ? this.db
          .prepare("SELECT * FROM learnings WHERE project_id = ? OR scope = 'transcendent' ORDER BY updated_at DESC")
          .all(projectId)
      : this.db.prepare("SELECT * FROM learnings ORDER BY updated_at DESC").all();
    return rows.map(mapLearning);
  }

  createArtifact(input: Omit<Artifact, "id" | "createdAt">): Artifact {
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO artifacts
          (id, project_id, task_id, run_id, kind, title, path, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.taskId ?? null,
        input.runId ?? null,
        input.kind,
        input.title,
        input.path,
        nowIso(),
      );
    const row = this.db.prepare("SELECT * FROM artifacts WHERE id = ?").get(id);
    return mapArtifact(row as SqlRow);
  }

  createUser(input: CreateUserInput): AuthUser {
    const id = randomUUID();
    const now = nowIso();
    this.db
      .prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)")
      .run(id, input.email.trim().toLowerCase(), input.passwordHash, now);
    return this.getUser(id);
  }

  getUser(id: string): AuthUser {
    const row = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`User not found: ${id}`);
    }
    return mapUser(row as SqlRow);
  }

  getUserCredentialsByEmail(email: string): { user: AuthUser; passwordHash: string } | null {
    const row = this.db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (!row) {
      return null;
    }
    return {
      user: mapUser(row as SqlRow),
      passwordHash: String((row as SqlRow).password_hash),
    };
  }

  createSession(input: CreateSessionInput): void {
    this.db
      .prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(randomUUID(), input.userId, input.tokenHash, input.expiresAt, nowIso());
  }

  getSessionUser(tokenHash: string): AuthUser | null {
    const row = this.db
      .prepare(
        `SELECT users.*
         FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
      )
      .get(tokenHash, nowIso());
    return row ? mapUser(row as SqlRow) : null;
  }

  deleteSession(tokenHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  deleteExpiredSessions(): void {
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
  }

  saveUserApiKey(input: SaveUserApiKeyInput): UserApiKey {
    const existing = this.db
      .prepare("SELECT * FROM user_api_keys WHERE user_id = ? AND provider = ?")
      .get(input.userId, input.provider);
    const now = nowIso();
    if (existing) {
      const row = existing as SqlRow;
      this.db
        .prepare("UPDATE user_api_keys SET encrypted_key = ?, updated_at = ? WHERE id = ?")
        .run(input.encryptedKey, now, String(row.id));
      return this.getUserApiKey(String(row.id));
    }

    const id = randomUUID();
    this.db
      .prepare(
        "INSERT INTO user_api_keys (id, user_id, provider, encrypted_key, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, input.userId, input.provider, input.encryptedKey, now, now);
    return this.getUserApiKey(id);
  }

  getUserApiKey(id: string): UserApiKey {
    const row = this.db.prepare("SELECT * FROM user_api_keys WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`API key not found: ${id}`);
    }
    return mapUserApiKey(row as SqlRow);
  }

  listUserApiKeys(userId: string): UserApiKey[] {
    return this.db
      .prepare("SELECT * FROM user_api_keys WHERE user_id = ? ORDER BY provider")
      .all(userId)
      .map(mapUserApiKey);
  }

  getEncryptedUserApiKey(userId: string, provider: ApiKeyProvider): string | null {
    const row = this.db
      .prepare("SELECT encrypted_key FROM user_api_keys WHERE user_id = ? AND provider = ?")
      .get(userId, provider) as SqlRow | undefined;
    return row ? String(row.encrypted_key) : null;
  }

  getFirstEncryptedApiKey(provider: ApiKeyProvider): string | null {
    const row = this.db
      .prepare("SELECT encrypted_key FROM user_api_keys WHERE provider = ? ORDER BY updated_at DESC LIMIT 1")
      .get(provider) as SqlRow | undefined;
    return row ? String(row.encrypted_key) : null;
  }

  getAiSettings(projectId: string): AiSettings {
    const row = this.db.prepare("SELECT * FROM ai_settings WHERE project_id = ?").get(projectId);
    if (row) {
      return mapAiSettings(row as SqlRow);
    }
    return this.upsertAiSettings({ projectId });
  }

  upsertAiSettings(input: UpsertAiSettingsInput): AiSettings {
    const existing = this.db.prepare("SELECT * FROM ai_settings WHERE project_id = ?").get(input.projectId);
    const now = nowIso();
    if (existing) {
      const current = mapAiSettings(existing as SqlRow);
      this.db
        .prepare(
          `UPDATE ai_settings
           SET mode = ?, require_approval = ?, allow_execution = ?, updated_at = ?
           WHERE project_id = ?`,
        )
        .run(
          input.mode ?? current.mode,
          boolToInt(input.requireApproval ?? current.requireApproval),
          boolToInt(input.allowExecution ?? current.allowExecution),
          now,
          input.projectId,
        );
      return this.getAiSettings(input.projectId);
    }

    this.db
      .prepare(
        `INSERT INTO ai_settings
          (project_id, mode, require_approval, allow_execution, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.projectId,
        input.mode ?? "manual",
        boolToInt(input.requireApproval ?? true),
        boolToInt(input.allowExecution ?? false),
        now,
        now,
      );
    return this.getAiSettings(input.projectId);
  }

  upsertAiModel(input: UpsertAiModelInput): AiModel {
    const existing = this.db
      .prepare("SELECT * FROM ai_models WHERE project_id = ? AND role = ? AND provider = ? AND model = ?")
      .get(input.projectId, input.role, input.provider, input.model);
    const now = nowIso();
    if (existing) {
      const row = existing as SqlRow;
      this.db
        .prepare("UPDATE ai_models SET enabled = ?, updated_at = ? WHERE id = ?")
        .run(boolToInt(input.enabled ?? mapAiModel(row).enabled), now, String(row.id));
      return this.getAiModel(String(row.id));
    }

    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO ai_models
          (id, project_id, provider, model, role, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.projectId, input.provider, input.model, input.role, boolToInt(input.enabled ?? true), now, now);
    return this.getAiModel(id);
  }

  getAiModel(id: string): AiModel {
    const row = this.db.prepare("SELECT * FROM ai_models WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`AI model not found: ${id}`);
    }
    return mapAiModel(row as SqlRow);
  }

  listAiModels(projectId: string): AiModel[] {
    return this.db
      .prepare("SELECT * FROM ai_models WHERE project_id = ? ORDER BY role, provider, model")
      .all(projectId)
      .map(mapAiModel);
  }

  ensureDefaultAiModels(projectId: string): AiModel[] {
    const existing = this.listAiModels(projectId);
    if (existing.length > 0) {
      return existing;
    }
    const defaults: Array<Pick<UpsertAiModelInput, "provider" | "model" | "role">> = [
      { provider: "openai", model: "gpt-5.4-mini", role: "planner" },
      { provider: "openai", model: "gpt-5.4-mini", role: "builder" },
      { provider: "openai", model: "gpt-5.4-mini", role: "evaluator" },
      { provider: "openai", model: "gpt-5.4-mini", role: "chat" },
    ];
    for (const item of defaults) {
      this.upsertAiModel({ projectId, ...item, enabled: true });
    }
    return this.listAiModels(projectId);
  }

  createAiChatSession(input: CreateAiChatSessionInput): AiChatSession {
    const id = randomUUID();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO ai_chat_sessions
          (id, project_id, task_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.projectId, input.taskId ?? null, input.title ?? "Chat Chavess", now, now);
    return this.getAiChatSession(id);
  }

  getAiChatSession(id: string): AiChatSession {
    const row = this.db.prepare("SELECT * FROM ai_chat_sessions WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`AI chat session not found: ${id}`);
    }
    return mapAiChatSession(row as SqlRow);
  }

  listAiChatSessions(projectId: string): AiChatSession[] {
    return this.db
      .prepare("SELECT * FROM ai_chat_sessions WHERE project_id = ? ORDER BY updated_at DESC")
      .all(projectId)
      .map(mapAiChatSession);
  }

  createAiMessage(input: CreateAiMessageInput): AiMessage {
    const session = this.getAiChatSession(input.sessionId);
    const id = randomUUID();
    const now = nowIso();
    this.db
      .prepare(
        "INSERT INTO ai_messages (id, session_id, role, content, model, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, input.sessionId, input.role, input.content, input.model ?? null, now);
    this.db
      .prepare("UPDATE ai_chat_sessions SET updated_at = ? WHERE id = ?")
      .run(now, session.id);
    return this.getAiMessage(id);
  }

  getAiMessage(id: string): AiMessage {
    const row = this.db.prepare("SELECT * FROM ai_messages WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`AI message not found: ${id}`);
    }
    return mapAiMessage(row as SqlRow);
  }

  listAiMessages(sessionId: string): AiMessage[] {
    return this.db
      .prepare("SELECT * FROM ai_messages WHERE session_id = ? ORDER BY created_at")
      .all(sessionId)
      .map(mapAiMessage);
  }

  createAiActionRequest(input: CreateAiActionRequestInput): AiActionRequest {
    const id = randomUUID();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO ai_action_requests
          (id, project_id, task_id, kind, status, risk, title, payload, decision_reason, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.taskId ?? null,
        input.kind,
        input.status ?? "pending",
        input.risk,
        input.title,
        JSON.stringify(input.payload),
        input.decisionReason ?? "",
        now,
        now,
      );
    return this.getAiActionRequest(id);
  }

  getAiActionRequest(id: string): AiActionRequest {
    const row = this.db.prepare("SELECT * FROM ai_action_requests WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`AI action request not found: ${id}`);
    }
    return mapAiActionRequest(row as SqlRow);
  }

  listAiActionRequests(projectId: string, status?: AiActionStatus): AiActionRequest[] {
    const rows = status
      ? this.db
          .prepare("SELECT * FROM ai_action_requests WHERE project_id = ? AND status = ? ORDER BY created_at DESC")
          .all(projectId, status)
      : this.db
          .prepare("SELECT * FROM ai_action_requests WHERE project_id = ? ORDER BY created_at DESC")
          .all(projectId);
    return rows.map(mapAiActionRequest);
  }

  updateAiActionRequestStatus(id: string, status: AiActionStatus, decisionReason = ""): AiActionRequest {
    this.db
      .prepare("UPDATE ai_action_requests SET status = ?, decision_reason = ?, updated_at = ? WHERE id = ?")
      .run(status, decisionReason, nowIso(), id);
    return this.getAiActionRequest(id);
  }

  recordAiEvent(input: RecordAiEventInput): AiEvent {
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO ai_events
          (id, project_id, task_id, type, actor, summary, payload, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.projectId,
        input.taskId ?? null,
        input.type,
        input.actor,
        input.summary,
        JSON.stringify(input.payload ?? {}),
        nowIso(),
      );
    return this.getAiEvent(id);
  }

  getAiEvent(id: string): AiEvent {
    const row = this.db.prepare("SELECT * FROM ai_events WHERE id = ?").get(id);
    if (!row) {
      throw new Error(`AI event not found: ${id}`);
    }
    return mapAiEvent(row as SqlRow);
  }

  listAiEvents(projectId: string, limit = 50): AiEvent[] {
    return this.db
      .prepare("SELECT * FROM ai_events WHERE project_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(projectId, limit)
      .map(mapAiEvent);
  }

  getDashboard(projectId: string): ProjectDashboard {
    const project = this.getProject(projectId);
    const tasks = this.listTasks(projectId);
    const missions = this.listMissions(projectId);
    const recentRuns = this.listRuns(projectId, 8);
    const recentGates = this.listGates(projectId, 12);
    const learnings = this.listLearnings(projectId);

    return {
      project,
      counts: {
        missions: missions.length,
        tasks: tasks.length,
        todo: tasks.filter((task) => task.status === "todo").length,
        inProgress: tasks.filter((task) => task.status === "in_progress").length,
        blocked: tasks.filter((task) => task.status === "blocked").length,
        done: tasks.filter((task) => task.status === "done").length,
        runs: recentRuns.length,
        failedGates: recentGates.filter((gate) => gate.status === "failed").length,
        learnings: learnings.length,
      },
      currentTasks: tasks.filter((task) => task.status !== "done").slice(0, 8),
      recentRuns,
      recentGates,
    };
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        cwd TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS missions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        identifier TEXT NOT NULL,
        title TEXT NOT NULL,
        objective TEXT NOT NULL,
        status TEXT NOT NULL,
        spec_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(project_id, identifier)
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        mission_id TEXT REFERENCES missions(id) ON DELETE SET NULL,
        identifier TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        assignee_role TEXT NOT NULL,
        spec_path TEXT NOT NULL,
        checkout_run_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(project_id, identifier)
      );

      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        agent_role TEXT NOT NULL,
        adapter TEXT NOT NULL,
        command TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        exit_code INTEGER,
        stdout TEXT NOT NULL DEFAULT '',
        stderr TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS gate_results (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        run_id TEXT REFERENCES runs(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        command TEXT NOT NULL,
        status TEXT NOT NULL,
        exit_code INTEGER,
        stdout TEXT NOT NULL DEFAULT '',
        stderr TEXT NOT NULL DEFAULT '',
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS learnings (
        id TEXT PRIMARY KEY,
        project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
        scope TEXT NOT NULL,
        title TEXT NOT NULL,
        source_path TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(source_path, scope)
      );

      CREATE TABLE IF NOT EXISTS artifacts (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        run_id TEXT REFERENCES runs(id) ON DELETE SET NULL,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        path TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        encrypted_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(user_id, provider)
      );

      CREATE TABLE IF NOT EXISTS ai_models (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        role TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(project_id, role, provider, model)
      );

      CREATE TABLE IF NOT EXISTS ai_settings (
        project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
        mode TEXT NOT NULL DEFAULT 'manual',
        require_approval INTEGER NOT NULL DEFAULT 1,
        allow_execution INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_chat_sessions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        model TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_action_requests (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        kind TEXT NOT NULL,
        status TEXT NOT NULL,
        risk TEXT NOT NULL,
        title TEXT NOT NULL,
        payload TEXT NOT NULL,
        decision_reason TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_events (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        type TEXT NOT NULL,
        actor TEXT NOT NULL,
        summary TEXT NOT NULL,
        payload TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
    `);
  }
}

export function defaultGateCommands(): GateCommand[] {
  return [
    { name: "typecheck", command: "npm run typecheck --if-present" },
    { name: "test", command: "npm test --if-present" },
  ];
}

function mapProject(row: SqlRow): Project {
  return {
    id: String(row.id),
    name: String(row.name),
    cwd: String(row.cwd),
    description: String(row.description ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMission(row: SqlRow): Mission {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    identifier: String(row.identifier),
    title: String(row.title),
    objective: String(row.objective),
    status: String(row.status) as MissionStatus,
    specPath: String(row.spec_path),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapTask(row: SqlRow): Task {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    missionId: row.mission_id ? String(row.mission_id) : null,
    identifier: String(row.identifier),
    title: String(row.title),
    status: String(row.status) as TaskStatus,
    assigneeRole: String(row.assignee_role) as AgentRole,
    specPath: String(row.spec_path),
    checkoutRunId: row.checkout_run_id ? String(row.checkout_run_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapRun(row: SqlRow): Run {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    agentRole: String(row.agent_role) as AgentRole,
    adapter: String(row.adapter) as AdapterType,
    command: String(row.command),
    status: String(row.status) as RunStatus,
    startedAt: String(row.started_at),
    finishedAt: row.finished_at ? String(row.finished_at) : null,
    exitCode: row.exit_code === null || row.exit_code === undefined ? null : Number(row.exit_code),
    stdout: String(row.stdout ?? ""),
    stderr: String(row.stderr ?? ""),
  };
}

function mapGate(row: SqlRow): GateResult {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    runId: row.run_id ? String(row.run_id) : null,
    name: String(row.name),
    command: String(row.command),
    status: String(row.status) as "passed" | "failed" | "skipped",
    exitCode: row.exit_code === null || row.exit_code === undefined ? null : Number(row.exit_code),
    stdout: String(row.stdout ?? ""),
    stderr: String(row.stderr ?? ""),
    startedAt: String(row.started_at),
    finishedAt: String(row.finished_at),
  };
}

function mapLearning(row: SqlRow): Learning {
  return {
    id: String(row.id),
    projectId: row.project_id ? String(row.project_id) : null,
    scope: String(row.scope) as LearningScope,
    title: String(row.title),
    sourcePath: String(row.source_path),
    body: String(row.body),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapArtifact(row: SqlRow): Artifact {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    runId: row.run_id ? String(row.run_id) : null,
    kind: String(row.kind),
    title: String(row.title),
    path: String(row.path),
    createdAt: String(row.created_at),
  };
}

function mapUser(row: SqlRow): AuthUser {
  return {
    id: String(row.id),
    email: String(row.email),
    createdAt: String(row.created_at),
  };
}

function mapUserApiKey(row: SqlRow): UserApiKey {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    provider: String(row.provider) as ApiKeyProvider,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiSettings(row: SqlRow): AiSettings {
  return {
    projectId: String(row.project_id),
    mode: String(row.mode) as AiMode,
    requireApproval: intToBool(row.require_approval),
    allowExecution: intToBool(row.allow_execution),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiModel(row: SqlRow): AiModel {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    provider: String(row.provider) as ApiKeyProvider,
    model: String(row.model),
    role: String(row.role) as AiModelRole,
    enabled: intToBool(row.enabled),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiChatSession(row: SqlRow): AiChatSession {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    title: String(row.title),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiMessage(row: SqlRow): AiMessage {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    role: String(row.role) as AiMessageRole,
    content: String(row.content),
    model: row.model ? String(row.model) : null,
    createdAt: String(row.created_at),
  };
}

function mapAiActionRequest(row: SqlRow): AiActionRequest {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    kind: String(row.kind) as AiActionKind,
    status: String(row.status) as AiActionStatus,
    risk: String(row.risk) as AiCommandRiskLevel,
    title: String(row.title),
    payload: parseJsonObject(row.payload),
    decisionReason: String(row.decision_reason ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAiEvent(row: SqlRow): AiEvent {
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    taskId: row.task_id ? String(row.task_id) : null,
    type: String(row.type),
    actor: String(row.actor) as "system" | "user" | "ai",
    summary: String(row.summary),
    payload: parseJsonObject(row.payload),
    createdAt: String(row.created_at),
  };
}

function boolToInt(value: boolean): number {
  return value ? 1 : 0;
}

function intToBool(value: unknown): boolean {
  return Number(value) === 1;
}

function parseJsonObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "string" || value.length === 0) {
    return {};
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
