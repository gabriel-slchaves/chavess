import { createOpenAI } from "@ai-sdk/openai";
import { generateText } from "ai";
import type { ChavessDb } from "@chavess/db";
import type { AiModelRole } from "@chavess/shared";
import type { AiRoleModel, AiTextRequest, AiTextResult } from "../types.js";
import { decryptSecret } from "./secrets.js";

export async function generateRoleText(db: ChavessDb, projectId: string, request: AiTextRequest): Promise<AiTextResult> {
  const resolved = resolveRoleModel(db, projectId, request.role);
  if (!resolved.model || !resolved.apiKey || resolved.model.provider !== "openai") {
    return {
      text: request.fallback,
      model: resolved.model?.model ?? null,
      provider: resolved.model?.provider ?? null,
      usedFallback: true,
    };
  }

  try {
    const openai = createOpenAI({ apiKey: resolved.apiKey });
    const response = await generateText({
      model: openai(resolved.model.model),
      system: request.system,
      prompt: request.prompt,
    });
    return {
      text: response.text,
      model: resolved.model.model,
      provider: resolved.model.provider,
      usedFallback: false,
    };
  } catch (error) {
    return {
      text: `${request.fallback}\n\n[AI fallback ativo: ${formatError(error)}]`,
      model: resolved.model.model,
      provider: resolved.model.provider,
      usedFallback: true,
    };
  }
}

export function resolveRoleModel(db: ChavessDb, projectId: string, role: AiModelRole): AiRoleModel {
  const model = db.ensureDefaultAiModels(projectId).find((candidate) => candidate.role === role && candidate.enabled) ?? null;
  if (!model) {
    return { role, model: null, apiKey: null };
  }
  const encrypted = db.getFirstEncryptedApiKey(model.provider);
  return {
    role,
    model,
    apiKey: encrypted ? decryptSecret(encrypted) : null,
  };
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
