# Stacks — Quality Gates por Linguagem e Framework

## Node.js / TypeScript

# Linter
npm run lint        # ESLint
npx tsc --noEmit   # TypeScript type check

# Testes
npm run test:unit                           # Jest / Vitest
npm run test:unit -- --coverage             # com cobertura
npm run test:integration
npm run test:e2e                            # Playwright / Cypress

# Dependências circulares
npx madge --circular src/

# Dependências desatualizadas
npm audit --audit-level=high

## Instalação rápida de tooling:

npm install -D eslint typescript @typescript-eslint/parser jest @types/jest ts-jest
npm install -D madge

## init.sh — Template por Stack

## Node.js / TypeScript

#!/bin/bash
set -e
echo "════════════ CHAVESS BOOTSTRAP ════════════"
echo "Projeto: $(node -p "require('./package.json').name")"
echo "$(date '+%Y-%m-%d %H:%M')"
echo ""
echo "── CONTEXTO ─────────────────────────────"
cat .harness/AGENTS.md
echo ""
echo "── PROGRESSO ────────────────────────────"
cat .harness/progress.md
echo ""
echo "── APRENDIZADOS ─────────────────────────"
cat .harness/LEARNINGS.md
echo ""
echo "── GIT ──────────────────────────────────"
git log --oneline -10
echo ""
echo "── QUALITY GATES ────────────────────────"
npm run lint 2>&1 | tail -3
npx tsc --noEmit 2>&1 | tail -3
npm run test:unit -- --passWithNoTests 2>&1 | tail -5
echo "════════════════════════════════════════"
echo "BOOTSTRAP COMPLETO. Leia o contexto acima."
echo "════════════════════════════════════════"