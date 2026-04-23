import type { ChavessDb } from "@chavess/db";
import { buildProjectContext } from "../context.js";
import { generateRoleText } from "../providers/index.js";
import type { AiChatResult } from "../types.js";
import { orchestratePlan, orchestrateRun } from "../orchestrator/index.js";

export async function handleChatMessage(
  db: ChavessDb,
  projectId: string,
  sessionId: string,
  content: string,
): Promise<AiChatResult> {
  const settings = db.getAiSettings(projectId);
  const userMessage = db.createAiMessage({
    sessionId,
    role: "user",
    content,
  });

  if (settings.mode === "manual") {
    const assistantMessage = db.createAiMessage({
      sessionId,
      role: "assistant",
      content: "IA esta em modo manual. Ative o modo assistido ou autonomo para usar o chat como orquestrador.",
      model: null,
    });
    return { userMessage, assistantMessage };
  }

  const command = parseNaturalLanguageCommand(content);
  if (command.kind === "plan") {
    const result = await orchestratePlan(db, {
      projectId,
      ...(command.missionIdentifier ? { missionIdentifier: command.missionIdentifier } : {}),
    });
    const assistantMessage = db.createAiMessage({
      sessionId,
      role: "assistant",
      content: result.message,
      model: null,
    });
    return { userMessage, assistantMessage, ...(result.action ? { action: result.action } : {}) };
  }
  if (command.kind === "run") {
    const result = await orchestrateRun(db, { projectId, taskIdentifier: command.taskIdentifier });
    const assistantMessage = db.createAiMessage({
      sessionId,
      role: "assistant",
      content: result.message,
      model: null,
    });
    return { userMessage, assistantMessage, ...(result.action ? { action: result.action } : {}) };
  }

  const context = buildProjectContext(db, projectId);
  const previousMessages = db
    .listAiMessages(sessionId)
    .slice(-12)
    .map((message) => `${message.role}: ${message.content}`)
    .join("\n");
  const response = await generateRoleText(db, projectId, {
    role: "chat",
    system:
      "Voce e o Chavess AI, um orquestrador de engenharia auditavel. Seja direto, preserve controle humano e nunca oculte acoes.",
    prompt:
      `Projeto: ${context.project.name}\n\nMissoes:\n${context.missionSummary}\n\nTasks:\n${context.taskSummary}\n\nMemoria:\n${context.memorySummary}\n\nChat:\n${previousMessages}\n\nUsuario: ${content}`,
    fallback:
      "Recebi sua mensagem. Sem API key ativa, posso operar comandos reconhecidos como: criar task, planejar proxima task, executar TASK-001.",
  });
  const assistantMessage = db.createAiMessage({
    sessionId,
    role: "assistant",
    content: response.text,
    model: response.model,
  });
  db.recordAiEvent({
    projectId,
    type: "ai.chat.message",
    actor: "ai",
    summary: "Resposta de chat gerada.",
    payload: { sessionId, model: response.model, fallback: response.usedFallback },
  });
  return { userMessage, assistantMessage };
}

function parseNaturalLanguageCommand(content: string):
  | { kind: "plan"; missionIdentifier?: string }
  | { kind: "run"; taskIdentifier: string }
  | { kind: "none" } {
  const normalized = content.toLowerCase();
  const taskMatch = content.match(/\btask-\d{3,}\b/i);
  if (/\b(execute|executar|rode|rodar|run)\b/.test(normalized) && taskMatch) {
    return { kind: "run", taskIdentifier: taskMatch[0].toUpperCase() };
  }
  if (/\b(crie|criar|planeje|planejar|plan)\b/.test(normalized) && /\b(task|tarefa|proxima|próxima)\b/.test(normalized)) {
    const missionMatch = content.match(/\bmission-\d{3,}\b/i);
    return {
      kind: "plan",
      ...(missionMatch ? { missionIdentifier: missionMatch[0].toUpperCase() } : {}),
    };
  }
  return { kind: "none" };
}
