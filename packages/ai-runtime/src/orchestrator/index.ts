import type { ChavessDb } from "@chavess/db";
import { createTask, evaluateTask, runGates, runTask } from "@chavess/runner";
import type { AiActionRequest } from "@chavess/shared";
import type {
  AiEvaluateRequest,
  AiGateRequest,
  AiOrchestratorResult,
  AiPlanRequest,
  AiRunRequest,
} from "../types.js";
import { suggestBuilderCommand } from "../builder/index.js";
import { suggestEvaluation } from "../evaluator/index.js";
import { suggestTaskPlan } from "../planner/index.js";
import { classifyCommandRisk } from "./safety.js";

export async function orchestratePlan(db: ChavessDb, request: AiPlanRequest): Promise<AiOrchestratorResult> {
  const settings = db.getAiSettings(request.projectId);
  const suggestion = await suggestTaskPlan(db, request.projectId, request.missionIdentifier);
  const project = db.getProject(request.projectId);

  if (settings.mode === "manual") {
    return manualBlocked("Planner IA desativado em modo manual.");
  }

  if (settings.mode === "assisted" || settings.requireApproval) {
    const action = db.createAiActionRequest({
      projectId: request.projectId,
      kind: "task",
      risk: "approval_required",
      title: `Criar task: ${suggestion.title}`,
      payload: {
        operation: "createTask",
        missionIdentifier: request.missionIdentifier,
        title: suggestion.title,
        body: suggestion.body,
      },
      decisionReason: "Modo assistido exige aprovacao para materializar tasks sugeridas pela IA.",
    });
    db.recordAiEvent({
      projectId: request.projectId,
      type: "ai.plan.suggested",
      actor: "ai",
      summary: action.title,
      payload: action.payload,
    });
    return assisted(action, "Plano sugerido e aguardando aprovacao.");
  }

  const task = createTask(db, project.cwd, suggestion.title, {
    body: suggestion.body,
    ...(request.missionIdentifier ? { missionIdentifier: request.missionIdentifier } : {}),
  });
  db.recordAiEvent({
    projectId: request.projectId,
    taskId: task.id,
    type: "ai.task.created",
    actor: "ai",
    summary: `${task.identifier}: ${task.title}`,
    payload: { task },
  });
  return executed(settings.mode, "Task criada autonomamente pela IA.", task);
}

export async function orchestrateRun(db: ChavessDb, request: AiRunRequest): Promise<AiOrchestratorResult> {
  const settings = db.getAiSettings(request.projectId);
  if (settings.mode === "manual") {
    return manualBlocked("Runner IA desativado em modo manual.");
  }
  const project = db.getProject(request.projectId);
  const suggestion = await suggestBuilderCommand(db, request.projectId, request.taskIdentifier, request.command);
  const risk = classifyCommandRisk(suggestion.command);

  if (risk.level === "blocked") {
    const action = createBlockedAction(db, request.projectId, suggestion.task.id, "command", suggestion.command, risk.reason);
    return {
      mode: settings.mode,
      executed: false,
      blocked: true,
      message: risk.reason,
      action,
    };
  }

  if (settings.mode === "assisted" || settings.requireApproval || risk.level === "approval_required") {
    const action = db.createAiActionRequest({
      projectId: request.projectId,
      taskId: suggestion.task.id,
      kind: "command",
      risk: risk.level,
      title: `Executar ${suggestion.task.identifier}`,
      payload: {
        operation: "runTask",
        taskIdentifier: suggestion.task.identifier,
        command: suggestion.command,
        rationale: suggestion.rationale,
      },
      decisionReason: risk.reason,
    });
    db.recordAiEvent({
      projectId: request.projectId,
      taskId: suggestion.task.id,
      type: "ai.run.suggested",
      actor: "ai",
      summary: action.title,
      payload: action.payload,
    });
    return assisted(action, "Execucao sugerida e aguardando aprovacao.");
  }

  if (!settings.allowExecution) {
    return manualBlocked("Execucao autonoma esta desabilitada nas configuracoes de IA.");
  }

  const result = await runTask(db, {
    cwd: project.cwd,
    taskIdentifier: suggestion.task.identifier,
    command: suggestion.command,
  });
  db.recordAiEvent({
    projectId: request.projectId,
    taskId: suggestion.task.id,
    type: "ai.run.executed",
    actor: "ai",
    summary: `Run ${result.run.status}: ${suggestion.task.identifier}`,
    payload: { runId: result.run.id, command: suggestion.command },
  });
  return executed(settings.mode, `Run ${result.run.status}.`, result.run);
}

export async function orchestrateGates(db: ChavessDb, request: AiGateRequest): Promise<AiOrchestratorResult> {
  const settings = db.getAiSettings(request.projectId);
  if (settings.mode === "manual") {
    return manualBlocked("Gates por IA desativados em modo manual.");
  }
  const project = db.getProject(request.projectId);
  const task = request.taskIdentifier ? db.getTaskByIdentifier(request.projectId, request.taskIdentifier.toUpperCase()) : null;
  const payload = { operation: "runGates", taskIdentifier: request.taskIdentifier };

  if (settings.mode === "assisted" || settings.requireApproval) {
    const action = db.createAiActionRequest({
      projectId: request.projectId,
      taskId: task?.id ?? null,
      kind: "command",
      risk: "approval_required",
      title: request.taskIdentifier ? `Rodar gates de ${request.taskIdentifier}` : "Rodar gates do projeto",
      payload,
      decisionReason: "Modo assistido exige aprovacao para execucao de gates.",
    });
    return assisted(action, "Gates sugeridos e aguardando aprovacao.");
  }

  if (!settings.allowExecution) {
    return manualBlocked("Execucao autonoma esta desabilitada nas configuracoes de IA.");
  }

  const result = await runGates(db, project.cwd, request.taskIdentifier);
  db.recordAiEvent({
    projectId: request.projectId,
    taskId: task?.id ?? null,
    type: "ai.gates.executed",
    actor: "ai",
    summary: `Gates executados: ${result.results.length}`,
    payload: { count: result.results.length },
  });
  return executed(settings.mode, "Gates executados autonomamente pela IA.", result);
}

export async function orchestrateEvaluate(db: ChavessDb, request: AiEvaluateRequest): Promise<AiOrchestratorResult> {
  const settings = db.getAiSettings(request.projectId);
  if (settings.mode === "manual") {
    return manualBlocked("Evaluator IA desativado em modo manual.");
  }
  const project = db.getProject(request.projectId);
  const task = db.getTaskByIdentifier(request.projectId, request.taskIdentifier.toUpperCase());
  if (!task) {
    throw new Error(`Task not found: ${request.taskIdentifier}`);
  }
  const suggestion = await suggestEvaluation(db, request.projectId, request.taskIdentifier);

  if (settings.mode === "assisted" || settings.requireApproval) {
    const action = db.createAiActionRequest({
      projectId: request.projectId,
      taskId: task.id,
      kind: "evaluation",
      risk: "approval_required",
      title: `Avaliar ${task.identifier}: ${suggestion.passed ? "PASS" : "FAIL"}`,
      payload: {
        operation: "evaluateTask",
        taskIdentifier: task.identifier,
        suggestion,
      },
      decisionReason: "Modo assistido exige aprovacao para mudar status da task.",
    });
    return assisted(action, "Avaliacao sugerida e aguardando aprovacao.");
  }

  const result = evaluateTask(db, project.cwd, task.identifier);
  db.recordAiEvent({
    projectId: request.projectId,
    taskId: task.id,
    type: "ai.evaluate.executed",
    actor: "ai",
    summary: `Evaluator ${result.passed ? "PASS" : "FAIL"}: ${task.identifier}`,
    payload: { suggestion, result },
  });
  return executed(settings.mode, "Avaliacao executada autonomamente pela IA.", result);
}

export function stopAi(db: ChavessDb, projectId: string): AiOrchestratorResult {
  const settings = db.upsertAiSettings({
    projectId,
    mode: "manual",
    allowExecution: false,
    requireApproval: true,
  });
  db.recordAiEvent({
    projectId,
    type: "ai.stop",
    actor: "user",
    summary: "IA desligada imediatamente.",
  });
  return {
    mode: settings.mode,
    executed: true,
    blocked: false,
    message: "IA desligada. Modo manual restaurado.",
    data: settings,
  };
}

export async function executeApprovedAction(db: ChavessDb, actionId: string): Promise<AiOrchestratorResult> {
  const action = db.getAiActionRequest(actionId);
  if (action.status !== "approved") {
    throw new Error(`Action ${action.id} is ${action.status}, not approved.`);
  }
  const project = db.getProject(action.projectId);
  const operation = typeof action.payload.operation === "string" ? action.payload.operation : "";
  if (operation === "createTask") {
    const createOptions = {
      ...(typeof action.payload.missionIdentifier === "string"
        ? { missionIdentifier: action.payload.missionIdentifier }
        : {}),
      ...(typeof action.payload.body === "string" ? { body: action.payload.body } : {}),
    };
    const task = createTask(db, project.cwd, requiredString(action.payload.title, "title"), {
      ...createOptions,
    });
    db.updateAiActionRequestStatus(action.id, "executed", "Aprovado e executado pelo usuario.");
    db.recordAiEvent({
      projectId: action.projectId,
      taskId: task.id,
      type: "ai.action.executed",
      actor: "user",
      summary: `Task criada: ${task.identifier}`,
      payload: { actionId: action.id },
    });
    return executed("assisted", "Acao aprovada executada.", task);
  }
  if (operation === "runTask") {
    const command = requiredString(action.payload.command, "command");
    const risk = classifyCommandRisk(command);
    if (risk.level === "blocked") {
      db.updateAiActionRequestStatus(action.id, "blocked", risk.reason);
      return { mode: "assisted", executed: false, blocked: true, message: risk.reason, action };
    }
    const result = await runTask(db, {
      cwd: project.cwd,
      taskIdentifier: requiredString(action.payload.taskIdentifier, "taskIdentifier"),
      command,
    });
    db.updateAiActionRequestStatus(action.id, "executed", "Aprovado e executado pelo usuario.");
    return executed("assisted", `Run ${result.run.status}.`, result.run);
  }
  if (operation === "runGates") {
    const result = await runGates(
      db,
      project.cwd,
      typeof action.payload.taskIdentifier === "string" ? action.payload.taskIdentifier : undefined,
    );
    db.updateAiActionRequestStatus(action.id, "executed", "Aprovado e executado pelo usuario.");
    return executed("assisted", "Gates executados.", result);
  }
  if (operation === "evaluateTask") {
    const result = evaluateTask(db, project.cwd, requiredString(action.payload.taskIdentifier, "taskIdentifier"));
    db.updateAiActionRequestStatus(action.id, "executed", "Aprovado e executado pelo usuario.");
    return executed("assisted", `Evaluator ${result.passed ? "PASS" : "FAIL"}.`, result);
  }
  throw new Error(`Unsupported AI action operation: ${operation}`);
}

function createBlockedAction(
  db: ChavessDb,
  projectId: string,
  taskId: string | null,
  kind: AiActionRequest["kind"],
  command: string,
  reason: string,
): AiActionRequest {
  const action = db.createAiActionRequest({
    projectId,
    taskId,
    kind,
    status: "blocked",
    risk: "blocked",
    title: "Acao de IA bloqueada",
    payload: { command },
    decisionReason: reason,
  });
  db.recordAiEvent({
    projectId,
    taskId,
    type: "ai.action.blocked",
    actor: "system",
    summary: reason,
    payload: { command },
  });
  return action;
}

function manualBlocked(message: string): AiOrchestratorResult {
  return {
    mode: "manual",
    executed: false,
    blocked: true,
    message,
  };
}

function assisted(action: AiActionRequest, message: string): AiOrchestratorResult {
  return {
    mode: "assisted",
    executed: false,
    blocked: false,
    message,
    action,
  };
}

function executed(mode: "assisted" | "autonomous" | "manual", message: string, data: unknown): AiOrchestratorResult {
  return {
    mode,
    executed: true,
    blocked: false,
    message,
    data,
  };
}

function requiredString(value: unknown, key: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`AI action payload missing ${key}.`);
  }
  return value;
}
