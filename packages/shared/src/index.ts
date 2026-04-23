export const CHAVESS_DIR = ".chavess";
export const CHAVESS_HOME_ENV = "CHAVESS_HOME";
export const DEFAULT_DAEMON_PORT = 4242;

export const agentRoles = [
  "planner",
  "generator",
  "evaluator",
  "fix",
  "review",
] as const;

export const taskStatuses = [
  "todo",
  "in_progress",
  "in_review",
  "blocked",
  "done",
  "cancelled",
] as const;

export const missionStatuses = ["planned", "in_progress", "done", "paused"] as const;
export const runStatuses = ["queued", "running", "passed", "failed", "cancelled"] as const;
export const gateStatuses = ["passed", "failed", "skipped"] as const;
export const adapterTypes = ["process", "codex_local", "claude_local", "opencode_local"] as const;
export const learningScopes = ["project", "transcendent"] as const;
export const aiModes = ["manual", "assisted", "autonomous"] as const;
export const aiModelRoles = ["planner", "builder", "evaluator", "chat"] as const;
export const aiMessageRoles = ["user", "assistant", "system"] as const;
export const aiActionStatuses = ["pending", "approved", "rejected", "executed", "blocked"] as const;
export const aiActionKinds = ["plan", "task", "command", "evaluation", "chat", "stop"] as const;
export const aiCommandRiskLevels = ["safe", "approval_required", "blocked"] as const;
export const apiKeyProviders = ["openai", "anthropic", "openrouter", "custom"] as const;

export type AgentRole = (typeof agentRoles)[number];
export type TaskStatus = (typeof taskStatuses)[number];
export type MissionStatus = (typeof missionStatuses)[number];
export type RunStatus = (typeof runStatuses)[number];
export type GateStatus = (typeof gateStatuses)[number];
export type AdapterType = (typeof adapterTypes)[number];
export type LearningScope = (typeof learningScopes)[number];
export type AiMode = (typeof aiModes)[number];
export type AiModelRole = (typeof aiModelRoles)[number];
export type AiMessageRole = (typeof aiMessageRoles)[number];
export type AiActionStatus = (typeof aiActionStatuses)[number];
export type AiActionKind = (typeof aiActionKinds)[number];
export type AiCommandRiskLevel = (typeof aiCommandRiskLevels)[number];
export type ApiKeyProvider = (typeof apiKeyProviders)[number];

export interface Project {
  id: string;
  name: string;
  cwd: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface Mission {
  id: string;
  projectId: string;
  identifier: string;
  title: string;
  objective: string;
  status: MissionStatus;
  specPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  missionId: string | null;
  identifier: string;
  title: string;
  status: TaskStatus;
  assigneeRole: AgentRole;
  specPath: string;
  checkoutRunId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Run {
  id: string;
  projectId: string;
  taskId: string | null;
  agentRole: AgentRole;
  adapter: AdapterType;
  command: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export interface GateCommand {
  name: string;
  command: string;
}

export interface GateResult {
  id: string;
  projectId: string;
  taskId: string | null;
  runId: string | null;
  name: string;
  command: string;
  status: GateStatus;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  startedAt: string;
  finishedAt: string;
}

export interface Learning {
  id: string;
  projectId: string | null;
  scope: LearningScope;
  title: string;
  sourcePath: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface Artifact {
  id: string;
  projectId: string;
  taskId: string | null;
  runId: string | null;
  kind: string;
  title: string;
  path: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface UserApiKey {
  id: string;
  userId: string;
  provider: ApiKeyProvider;
  createdAt: string;
  updatedAt: string;
}

export interface AiModel {
  id: string;
  projectId: string;
  provider: ApiKeyProvider;
  model: string;
  role: AiModelRole;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiSettings {
  projectId: string;
  mode: AiMode;
  requireApproval: boolean;
  allowExecution: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatSession {
  id: string;
  projectId: string;
  taskId: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessage {
  id: string;
  sessionId: string;
  role: AiMessageRole;
  content: string;
  model: string | null;
  createdAt: string;
}

export interface AiActionRequest {
  id: string;
  projectId: string;
  taskId: string | null;
  kind: AiActionKind;
  status: AiActionStatus;
  risk: AiCommandRiskLevel;
  title: string;
  payload: Record<string, unknown>;
  decisionReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiEvent {
  id: string;
  projectId: string;
  taskId: string | null;
  type: string;
  actor: "system" | "user" | "ai";
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AiCommandRisk {
  level: AiCommandRiskLevel;
  reason: string;
}

export interface ChavessConfig {
  version: 1;
  projectName: string;
  qualityGates: GateCommand[];
  defaultRun?: {
    adapter: AdapterType;
    command?: string;
  };
}

export interface ProjectDashboard {
  project: Project;
  counts: {
    missions: number;
    tasks: number;
    todo: number;
    inProgress: number;
    blocked: number;
    done: number;
    runs: number;
    failedGates: number;
    learnings: number;
  };
  currentTasks: Task[];
  recentRuns: Run[];
  recentGates: GateResult[];
}

export function isAgentRole(value: string): value is AgentRole {
  return (agentRoles as readonly string[]).includes(value);
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (taskStatuses as readonly string[]).includes(value);
}

export function isAdapterType(value: string): value is AdapterType {
  return (adapterTypes as readonly string[]).includes(value);
}

export function isAiMode(value: string): value is AiMode {
  return (aiModes as readonly string[]).includes(value);
}

export function isAiModelRole(value: string): value is AiModelRole {
  return (aiModelRoles as readonly string[]).includes(value);
}

export function isApiKeyProvider(value: string): value is ApiKeyProvider {
  return (apiKeyProviders as readonly string[]).includes(value);
}

export function assertAgentRole(value: string): AgentRole {
  if (!isAgentRole(value)) {
    throw new Error(`Unknown agent role: ${value}`);
  }
  return value;
}

export function assertAdapterType(value: string): AdapterType {
  if (!isAdapterType(value)) {
    throw new Error(`Unknown adapter type: ${value}`);
  }
  return value;
}

export function assertAiMode(value: string): AiMode {
  if (!isAiMode(value)) {
    throw new Error(`Unknown AI mode: ${value}`);
  }
  return value;
}

export function assertAiModelRole(value: string): AiModelRole {
  if (!isAiModelRole(value)) {
    throw new Error(`Unknown AI model role: ${value}`);
  }
  return value;
}

export function assertApiKeyProvider(value: string): ApiKeyProvider {
  if (!isApiKeyProvider(value)) {
    throw new Error(`Unknown API key provider: ${value}`);
  }
  return value;
}

export function formatIdentifier(prefix: "MISSION" | "TASK", index: number): string {
  return `${prefix}-${String(index).padStart(3, "0")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function truncateForLog(value: string, maxLength = 12000): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength)}\n[truncated ${value.length - maxLength} chars]`;
}
