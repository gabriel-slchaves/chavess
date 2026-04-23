import type { ChavessDb } from "@chavess/db";
import type { PlannedTaskSuggestion } from "../types.js";
import { buildProjectContext } from "../context.js";
import { generateRoleText } from "../providers/index.js";

export async function suggestTaskPlan(
  db: ChavessDb,
  projectId: string,
  missionIdentifier?: string,
): Promise<PlannedTaskSuggestion> {
  const context = buildProjectContext(db, projectId);
  const mission = missionIdentifier
    ? db.getMissionByIdentifier(projectId, missionIdentifier)
    : db.listMissions(projectId).at(-1) ?? null;
  const fallbackTitle = mission ? `Implementar primeira fatia de ${mission.title}` : "Criar primeira task verificavel";
  const fallbackBody =
    `Menor fatia verificavel sugerida pelo Planner.\n\n` +
    `Contexto: ${mission?.objective ?? "registrar uma missao antes de executar trabalho maior"}.\n` +
    "Criterios: manter escopo atomico, preservar modo manual e registrar gates.";

  const response = await generateRoleText(db, projectId, {
    role: "planner",
    system:
      "Voce e o Planner do Chavess Engineering. Responda somente com JSON: {\"title\":\"...\",\"body\":\"...\"}.",
    prompt:
      `Projeto: ${context.project.name}\n\nMissoes:\n${context.missionSummary}\n\nTasks:\n${context.taskSummary}\n\nMemoria:\n${context.memorySummary}\n\n` +
      `Crie a proxima task atomica${mission ? ` para ${mission.identifier}` : ""}.`,
    fallback: JSON.stringify({ title: fallbackTitle, body: fallbackBody }),
  });

  return parseTaskSuggestion(response.text, fallbackTitle, fallbackBody);
}

function parseTaskSuggestion(text: string, fallbackTitle: string, fallbackBody: string): PlannedTaskSuggestion {
  try {
    const parsed = JSON.parse(stripCodeFence(text)) as Partial<PlannedTaskSuggestion>;
    return {
      title: stringOrFallback(parsed.title, fallbackTitle),
      body: stringOrFallback(parsed.body, fallbackBody),
    };
  } catch {
    return {
      title: fallbackTitle,
      body: `${fallbackBody}\n\nResposta do planner:\n${text}`,
    };
  }
}

function stripCodeFence(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
}

function stringOrFallback(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}
