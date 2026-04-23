import type { ChavessDb } from "@chavess/db";
import type { BuilderCommandSuggestion } from "../types.js";
import { buildProjectContext } from "../context.js";
import { generateRoleText } from "../providers/index.js";

export async function suggestBuilderCommand(
  db: ChavessDb,
  projectId: string,
  taskIdentifier: string,
  providedCommand?: string,
): Promise<BuilderCommandSuggestion> {
  const task = db.getTaskByIdentifier(projectId, taskIdentifier.toUpperCase());
  if (!task) {
    throw new Error(`Task not found: ${taskIdentifier}`);
  }
  if (providedCommand?.trim()) {
    return {
      task,
      command: providedCommand.trim(),
      rationale: "Comando informado explicitamente pelo usuario.",
    };
  }

  const context = buildProjectContext(db, projectId);
  const fallbackCommand =
    "node -e \"console.log('AI builder suggestion only. Configure .chavess/config.json defaultRun.command or approve a concrete command.')\"";
  const response = await generateRoleText(db, projectId, {
    role: "builder",
    system:
      "Voce e o Builder do Chavess Engineering. Responda somente com JSON: {\"command\":\"...\",\"rationale\":\"...\"}. Nao sugira comandos destrutivos.",
    prompt:
      `Projeto: ${context.project.name}\n\nTask: ${task.identifier} ${task.title}\n\nContexto:\n${context.taskSummary}\n\n` +
      "Sugira um unico comando local para executar esta task.",
    fallback: JSON.stringify({
      command: fallbackCommand,
      rationale: "Sem API key ou modelo ativo, o builder gera apenas um comando neutro.",
    }),
  });

  return parseBuilderSuggestion(response.text, task, fallbackCommand);
}

function parseBuilderSuggestion(text: string, task: BuilderCommandSuggestion["task"], fallbackCommand: string) {
  try {
    const parsed = JSON.parse(stripCodeFence(text)) as Partial<BuilderCommandSuggestion>;
    return {
      task,
      command: typeof parsed.command === "string" && parsed.command.trim() ? parsed.command.trim() : fallbackCommand,
      rationale:
        typeof parsed.rationale === "string" && parsed.rationale.trim()
          ? parsed.rationale.trim()
          : "Sugestao gerada pelo Builder.",
    };
  } catch {
    return {
      task,
      command: fallbackCommand,
      rationale: text,
    };
  }
}

function stripCodeFence(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
}
