---
name: harness-engineering
description: >
  Sistema completo para inicializar, orquestrar e evoluir projetos pessoais usando
  Harness Engineering — uma metodologia de desenvolvimento com multi-agentes que previne
  os 6 anti-padrões críticos (One-Shot Hero, Vitória Prematura, Amnésia entre Sessões,
  Teste Fake, Tudo no Mesmo Processo, AI Slop Acumulado).

  Use esta skill sempre que o usuário mencionar "harness", "harness engineering",
  quiser inicializar um novo projeto com agentes, definir stacks e convenções para um
  projeto, criar AGENTS.md / progress.md / LEARNINGS.md, quiser estruturar um ciclo
  Planner → Generator → Evaluator → Fix, ou mencionar multi-agentes para projetos
  pessoais. Também use quando o usuário pedir "bootstrap do projeto", "setup inicial",
  "definir convenções", "iniciar missão", "criar spec", ou qualquer variação de
  organização de desenvolvimento assistido por IA.
---

# Harness Engineering — Skill

## O que esta skill faz

Esta skill guia a criação e operação de projetos sob Harness Engineering:
um sistema operacional para desenvolvimento com multi-agentes que combina
guides (feedforward) + sensores (feedback) + memória persistente + orquestração
explícita de papéis de agente.

**Princípio:** Agente = Modelo + Harness. O Harness é o que torna o modelo confiável.

---

## Quando o usuário pede ajuda com um projeto

Siga sempre este fluxo, nesta ordem. Nunca pule etapas.

### Passo 1 — Identificar o modo

Pergunte (ou infira do contexto) em qual modo estamos:

| Modo | Gatilho | O que fazer |
|------|---------|-------------|
| **INIT** | Projeto novo, sem `.harness/` | Executar o fluxo de inicialização abaixo |
| **BOOTSTRAP** | Projeto existe, sessão nova | Executar `init.sh` e identificar próxima task |
| **MISSÃO** | Usuário tem uma feature / tarefa nova | Executar ciclo Planner → Generator → Evaluator |
| **REVIEW** | Usuário quer checar qualidade geral | Executar Review Agent |
| **INTEGRAÇÃO** | Obsidian / Telegram | Ler `references/integrations.md` |

---

### Passo 2 — Modo INIT (projeto novo)

Se o projeto ainda não tem `.harness/`, execute este checklist em ordem:

#### 2.1 — Coletar contexto do projeto

Pergunte ao usuário:
- Nome do projeto e descrição em 1 frase
- Stack principal (ler `references/stacks.md` para opções)
- Linguagem principal
- Tem banco de dados? Qual?
- Tem frontend? Framework?
- Qual o objetivo de longo prazo do projeto?

#### 2.2 — Criar estrutura de arquivos

```
projeto/
├── .harness/
│   ├── AGENTS.md          ← criar agora, preenchido
│   ├── progress.md        ← criar agora, vazio com template
│   ├── LEARNINGS.md       ← criar agora, vazio com template
│   ├── init.sh            ← criar agora, adaptado à stack
│   └── specs/
│       └── .gitkeep
├── src/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── ...
```

#### 2.3 — Preencher AGENTS.md

Use o template abaixo. Preencha com as informações coletadas no 2.1.
Para quality gates específicos da stack, consulte `references/stacks.md`.

```markdown
# AGENTS.md — [Nome do Projeto]
Gerado em: [data]

## Identidade do projeto
- Descrição: [1 frase]
- Stack: [tecnologias]
- Linguagem principal: [linguagem]
- Convenção de commits: conventional commits
- Cobertura mínima: 80%

## Arquitetura atual
[Descrever em até 3 parágrafos. Se projeto novo, descrever a intenção.]

## Módulos e responsabilidades
[Listar pastas e o que cada uma faz. Ser específico.]

## Fronteiras invioláveis
- Services NÃO importam de controllers/handlers
- Módulos NÃO têm dependências circulares
- Cada módulo exporta seus próprios tipos
- [Adicionar regras específicas da stack]

## Quality gates (executados pelo Evaluator)
- [ ] Linter passa sem warnings
- [ ] Type checker passa sem erros
- [ ] Cobertura mínima 80% nos arquivos modificados
- [ ] Testes E2E passando (fluxo principal)
- [ ] Nenhuma dependência circular nova

## O que NÃO fazer
[Lista de antipadrões específicos desta stack e projeto]

## Integrações externas
[Obsidian, Telegram, APIs externas — descrever conexões]

## Contexto de sessão — ler sempre
1. Execute `bash .harness/init.sh`
2. Leia o `progress.md` e identifique a próxima tarefa
3. Leia o `LEARNINGS.md` antes de implementar qualquer coisa
4. Ao final de cada tarefa, atualize `progress.md`
```

#### 2.4 — Criar init.sh

Adapte à stack do projeto. Consulte `references/stacks.md` para os comandos corretos.

Estrutura base:

```bash
#!/bin/bash
# .harness/init.sh — Bootstrap de sessão Harness Engineering
set -e

echo "════════════════════════════════════"
echo "  HARNESS BOOTSTRAP"
echo "  Projeto: [nome]"
echo "  $(date '+%Y-%m-%d %H:%M')"
echo "════════════════════════════════════"

echo ""
echo "── ARQUITETURA E CONVENÇÕES ─────────"
cat .harness/AGENTS.md

echo ""
echo "── PROGRESSO ATUAL ──────────────────"
cat .harness/progress.md

echo ""
echo "── APRENDIZADOS ─────────────────────"
cat .harness/LEARNINGS.md

echo ""
echo "── GIT (últimos 10 commits) ─────────"
git log --oneline -10

echo ""
echo "── QUALITY GATES (snapshot) ─────────"
# [Inserir comandos específicos da stack aqui]
# Exemplo Node.js: npm run lint 2>&1 | tail -3
# Exemplo Python:  ruff check . 2>&1 | tail -3

echo ""
echo "════════════════════════════════════"
echo "  BOOTSTRAP COMPLETO."
echo "  Leia o contexto acima antes de qualquer ação."
echo "════════════════════════════════════"
```

#### 2.5 — Criar progress.md e LEARNINGS.md

Usar templates da seção de Templates abaixo.

---

### Passo 3 — Modo MISSÃO (nova feature/tarefa)

Quando o usuário tem algo novo para implementar:

#### 3.1 — Planner Agent

O Planner lê AGENTS.md + progress.md + LEARNINGS.md e então:

1. Escreve uma `mission-XXX.md` com:
   - Objetivo claro
   - Definition of Done (critérios verificáveis)
   - O que está FORA do escopo

2. Decompõe em tarefas atômicas (`task-XXX.md`) onde cada tarefa:
   - Modifica no máximo 5 arquivos
   - Estima ~200-400 linhas de código
   - Tem critérios de aceite verificáveis pelo Evaluator
   - Declara dependências entre tarefas

3. Atualiza `progress.md` com a lista completa de tarefas

**Regra do Planner:** Se não consegue decompor em menos de 10 tarefas, a missão é grande demais. Dividir em 2 missões.

#### 3.2 — Generator Agent (contexto limpo)

O Generator recebe APENAS:
- A `task-XXX.md` específica
- Os arquivos diretamente relevantes (máx 5)
- O `AGENTS.md` (sempre)

O Generator NÃO recebe histórico de outras tasks. Implementa, escreve testes unitários, documenta inline, commita.

Formato de commit:
```
feat(escopo): descrição curta

TASK-XXX: descrição da tarefa
Status: DONE

[decisões não-óbvias, se houver]
```

#### 3.3 — Evaluator Agent (contexto isolado)

O Evaluator recebe APENAS:
- O diff do código (output do Generator)
- A `task-XXX.md` (critérios de aceite)
- Os resultados dos quality gates

O Evaluator NUNCA viu o código sendo escrito. Executa gates em ordem:

```
Gate 1: Linter + type check
Gate 2: Testes unitários + cobertura
Gate 3: Contratos e interfaces
Gate 4: Testes de integração
Gate 5: Testes E2E (browser real)
Gate 6: Análise de dependências circulares
```

Veredicto: **PASS** → atualiza progress.md | **FAIL** → diagnóstico para Fix Agent

#### 3.4 — Fix Agent

Recebe APENAS o diagnóstico do Evaluator + arquivo com problema.
Corrige cirurgicamente. Não reescreve o que está correto.
Re-submete ao Evaluator.

**Regra:** Após 3 FAILs no mesmo gate, PARE e escalate para o desenvolvedor.

---

### Passo 4 — Protocolo de fim de sessão

Antes de encerrar qualquer sessão:

```
1. Atualizar progress.md com status atual de cada task
2. Se identificou padrão de erro/sucesso: registrar no LEARNINGS.md
3. Commit final: "chore: atualiza progress e learnings — [resumo]"
4. Declarar explicitamente: "Ficou pendente: [X]. Próxima sessão começa em: [Y]"
```

---

### Passo 5 — Fluxos de decisão

| Situação | Ação |
|----------|------|
| "Não sei se devo fazer X ou Y" | PARE. Documente a dúvida. Pergunte ao usuário. |
| "Contexto chegando ao limite" | PARE. Salve estado. Encerre a sessão. |
| "Evaluator falhou 3x na mesma coisa" | PARE. Escalate com diagnóstico completo. |
| "Tarefa maior do que planejado" | PARE Generator. Retorne ao Planner. |
| "Achei um bug fora da spec" | NÃO corrija. Registre no progress.md. |

---

## Templates

### progress.md

```markdown
# Progress — [Nome da Missão]

## Status geral
- Missão: [descrição em 1 frase]
- Iniciada em: [data]
- Última atualização: [data]
- Status: IN PROGRESS

## Checklist de tarefas

### Fase 1: [nome]
- [ ] TASK-001: [descrição] — TODO
- [ ] TASK-002: [descrição] — TODO

## Decisões tomadas
- [data] [decisão] porque [motivo]

## Bloqueios ativos
- (nenhum)

## Issues encontrados (para próximas missões)
- (nenhum)

## Contexto para próxima sessão
[3-5 linhas: o que foi feito, onde parou, o que vem a seguir]
```

### LEARNINGS.md

```markdown
# LEARNINGS.md — [Nome do Projeto]

## Padrões de erro já cometidos

### [data] — [título do padrão]
**O que aconteceu:** [descrição]
**Como foi detectado:** [linter / E2E / review / etc]
**Como corrigir:** [solução]
**Regra derivada:** [regra em 1 frase para o AGENTS.md]

---

## Padrões de sucesso

### [data] — [título]
**O que funcionou:** [descrição]
**Por que funcionou:** [análise]

## Limitações conhecidas desta sessão
- [contexto, ferramentas, ambiguidades]
```

### mission-XXX.md

```markdown
# Missão: [nome]

## Objetivo
[O que precisa estar funcionando ao final — 1 parágrafo]

## Definition of Done
- [ ] [critério concreto e verificável]
- [ ] Todos os quality gates passando
- [ ] progress.md atualizado
- [ ] LEARNINGS.md atualizado se identificou padrão

## Contexto de negócio
[Por que esta feature existe]

## Fora do escopo (esta missão)
- [explicitamente o que NÃO fazer]
```

### task-XXX.md

```markdown
# TASK-XXX: [nome]
## Parte da missão: missão-XXX

## O que implementar
[Descrição atômica e precisa]

## Arquivos envolvidos
- `src/[caminho]` — [o que muda]
- `tests/[caminho]` — [testes a escrever]

## Interface pública esperada
[Tipos, funções, endpoints ao final]

## Critérios de aceite (Evaluator verifica)
- [ ] [critério específico e testável]
- [ ] Linter passa
- [ ] Testes unitários escritos e passando

## Dependências
- Requer: [TASK-YYY]
- Paralelo a: [TASK-ZZZ]

## Budget estimado
- Arquivos: N
- Linhas: ~N
- Complexidade: baixa / média / alta
```

---

## Referências — quando ler

| Situação | Arquivo |
|----------|---------|
| Configurar quality gates da stack | `references/stacks.md` |
| Configurar Obsidian ou Telegram | `references/integrations.md` |
