import type { ChavessDb } from "@chavess/db";
import type { EvaluationSuggestion } from "../types.js";
import { buildProjectContext } from "../context.js";
import { generateRoleText } from "../providers/index.js";

export async function suggestEvaluation(
  db: ChavessDb,
  projectId: string,
  taskIdentifier: string,
): Promise<EvaluationSuggestion> {
  const task = db.getTaskByIdentifier(projectId, taskIdentifier.toUpperCase());
  if (!task) {
    throw new Error(`Task not found: ${taskIdentifier}`);
  }
  const gates = db.latestGatesForTask(task.id);
  const failedGates = gates.filter((gate) => gate.status !== "passed");
  const fallback = {
    passed: gates.length > 0 && failedGates.length === 0,
    rationale:
      gates.length === 0
        ? "Nenhum gate registrado para avaliar a task."
        : failedGates.length === 0
          ? "Todos os gates mais recentes passaram."
          : `Gates com falha: ${failedGates.map((gate) => gate.name).join(", ")}.`,
  };
  const context = buildProjectContext(db, projectId);
  const response = await generateRoleText(db, projectId, {
    role: "evaluator",
    system:
      "Voce e o Evaluator do Chavess Engineering. Responda somente com JSON: {\"passed\":true,\"rationale\":\"...\"}. Use gates como evidencia principal.",
    prompt:
      `Projeto: ${context.project.name}\nTask: ${task.identifier} ${task.title}\n\nGates:\n` +
      gates.map((gate) => `${gate.name}: ${gate.status} (${gate.exitCode})`).join("\n"),
    fallback: JSON.stringify(fallback),
  });

  return parseEvaluationSuggestion(response.text, fallback);
}

function parseEvaluationSuggestion(text: string, fallback: EvaluationSuggestion): EvaluationSuggestion {
  try {
    const parsed = JSON.parse(stripCodeFence(text)) as Partial<EvaluationSuggestion>;
    return {
      passed: typeof parsed.passed === "boolean" ? parsed.passed : fallback.passed,
      rationale:
        typeof parsed.rationale === "string" && parsed.rationale.trim()
          ? parsed.rationale.trim()
          : fallback.rationale,
    };
  } catch {
    return {
      ...fallback,
      rationale: `${fallback.rationale}\n\nResposta do evaluator:\n${text}`,
    };
  }
}

function stripCodeFence(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
}
