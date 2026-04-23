import type { AiCommandRisk } from "@chavess/shared";

const BLOCKED_PATTERNS = [
  /\brm\s+-rf\b/i,
  /\brmdir\s+\/s\b/i,
  /\bdel\s+\/[fq]\b/i,
  /\bremove-item\b.*\b-recurse\b/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\bgit\s+clean\b/i,
  /\bformat\b/i,
  /\bshutdown\b/i,
  /\breg\s+delete\b/i,
  /\.git[\\/]/i,
];

const APPROVAL_PATTERNS = [
  /\bpnpm\s+(add|remove|install)\b/i,
  /\bnpm\s+(install|i|uninstall)\b/i,
  /\byarn\s+(add|remove|install)\b/i,
  /\bgit\s+(push|pull|merge|rebase|commit)\b/i,
  /\bmove-item\b/i,
  /\brename-item\b/i,
  /\bcopy-item\b.*\b-recurse\b/i,
  /\bcp\s+-r\b/i,
  /\bmv\b/i,
  /\.env\b/i,
  /pnpm-lock\.yaml\b/i,
];

const SAFE_PATTERNS = [
  /\b(chavess|pnpm|npm)\s+(run\s+)?(test|typecheck|lint|build)\b/i,
  /\bpnpm\s+test\b/i,
  /\bnpm\s+test\b/i,
  /\bnode\s+-e\b/i,
  /\btsx\b/i,
];

export function classifyCommandRisk(command: string): AiCommandRisk {
  const normalized = command.trim();
  if (!normalized) {
    return { level: "blocked", reason: "Comando vazio." };
  }
  if (BLOCKED_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { level: "blocked", reason: "Comando destrutivo ou acesso a area critica detectado." };
  }
  if (APPROVAL_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { level: "approval_required", reason: "Comando altera dependencias, git ou arquivos sensiveis." };
  }
  if (SAFE_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { level: "safe", reason: "Comando reconhecido como gate, build ou execucao local controlada." };
  }
  return { level: "approval_required", reason: "Comando desconhecido exige aprovacao humana." };
}
