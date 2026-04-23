import type {
  AiActionRequest,
  AiMessage,
  AiMode,
  AiModel,
  AiModelRole,
  Project,
  Task,
} from "@chavess/shared";

export interface AiProjectContext {
  project: Project;
  missionSummary: string;
  taskSummary: string;
  memorySummary: string;
}

export interface AiRoleModel {
  role: AiModelRole;
  model: AiModel | null;
  apiKey: string | null;
}

export interface AiTextRequest {
  role: AiModelRole;
  system: string;
  prompt: string;
  fallback: string;
}

export interface AiTextResult {
  text: string;
  model: string | null;
  provider: string | null;
  usedFallback: boolean;
}

export interface AiChatRequest {
  projectId: string;
  sessionId: string;
  content: string;
}

export interface AiChatResult {
  userMessage: AiMessage;
  assistantMessage: AiMessage;
  action?: AiActionRequest;
}

export interface AiPlanRequest {
  projectId: string;
  missionIdentifier?: string;
}

export interface AiRunRequest {
  projectId: string;
  taskIdentifier: string;
  command?: string;
}

export interface AiGateRequest {
  projectId: string;
  taskIdentifier?: string;
}

export interface AiEvaluateRequest {
  projectId: string;
  taskIdentifier: string;
}

export interface AiOrchestratorResult {
  mode: AiMode;
  executed: boolean;
  blocked: boolean;
  message: string;
  action?: AiActionRequest;
  data?: unknown;
}

export interface PlannedTaskSuggestion {
  title: string;
  body: string;
}

export interface BuilderCommandSuggestion {
  task: Task;
  command: string;
  rationale: string;
}

export interface EvaluationSuggestion {
  passed: boolean;
  rationale: string;
}
