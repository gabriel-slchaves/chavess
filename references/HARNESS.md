# HARNESS ENGINEERING
## Sistema Operacional para Desenvolvimento com Multi-Agentes

> Versão 1.0 — documento vivo  
> Este arquivo é lido pelo agente no início de cada sessão. É parte do bootstrap.

---

## 0. Princípio Central

**Agente = Modelo + Harness.**

O modelo (Claude, GPT, etc.) é apenas o núcleo cognitivo. O Harness é tudo o que transforma esse núcleo em um sistema confiável: guides, memória, sensores, protocolos e qualidade. Sem Harness, o agente é brilhante e caótico. Com Harness, ele é confiável e incremental.

---

## 1. Os 6 Anti-Padrões que Este Sistema Previne

### Problema 1 — One-Shot Hero
O agente tenta implementar tudo de uma vez. O contexto estoura. O resultado é feature pela metade, sem documentação, testes quebrados.

**Solução:** Toda missão é obrigatoriamente decomposta em tarefas atômicas pelo Planner antes de qualquer linha de código. Nenhuma tarefa pode exceder o budget de contexto definido. O Generator só recebe uma tarefa por vez.

---

### Problema 2 — Vitória Prematura
O agente vê progresso parcial e declara "pronto". 3 de 10 features passam e ele encerra a missão.

**Solução:** O `progress.md` mantém um checklist explícito de todas as tarefas. O Evaluator só marca uma tarefa como concluída após todos os quality gates passarem. A missão só é encerrada quando 100% do checklist estiver verde.

---

### Problema 3 — Amnésia entre Sessões
Cada sessão começa do zero. 50% dos tokens são gastos reentendendo o contexto anterior. 20% refazendo trabalho já feito.

**Solução:** O `init.sh` é executado no início de cada sessão e injeta automaticamente o `progress.md`, o `LEARNINGS.md` e o resumo de arquitetura. O agente nunca começa cego.

---

### Problema 4 — Teste Fake
O agente faz `curl /api` retorna 200 e declara a feature pronta. Na realidade: botão não clica, form não submete, CSS desalinhado, validação ausente.

**Solução:** O Evaluator é um agente separado que nunca viu o código sendo escrito. Ele executa testes E2E reais (Playwright, Cypress ou equivalente), valida contratos de interface e só passa quando o comportamento real, não o status HTTP, está correto.

---

### Problema 5 — Tudo no Mesmo Processo
Quem escreve o código também julga se está bom. Raposa cuidando do galinheiro. O contexto fica poluído com implementação e avaliação misturadas.

**Solução:** Três processos obrigatoriamente separados com contextos isolados: Planner (decompõe), Generator (implementa), Evaluator (valida). O Evaluator nunca recebe o histórico do Generator — só o output.

---

### Problema 6 — AI Slop Acumulado
O código compila, mas a qualidade degrada silenciosamente a cada sessão. Lógica duplicada, fronteiras violadas, dependências circulares.

**Solução:** Quality gates automáticos em cada ciclo (linter, type checker, coverage mínima, análise de dependências). O `LEARNINGS.md` registra padrões de degradação identificados. O Review Agent faz análise estrutural periódica.

---

## 2. Arquitetura do Sistema

```
MISSÃO (input do desenvolvedor)
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│  HARNESS                                                 │
│                                                          │
│  GUIDES (feedforward)        SENSORS (feedback)          │
│  ├── AGENTS.md               ├── Linters / type check    │
│  ├── SPEC / tasks            ├── Testes E2E              │
│  ├── Arquitetura docs        ├── Coverage check          │
│  └── Convenções              └── Review agent            │
│                │                          │              │
│                ▼                          │              │
│         ┌─────────────┐                  │              │
│         │   PLANNER   │ ◄── lê AGENTS.md │              │
│         │   agent     │                  │              │
│         └──────┬──────┘                  │              │
│                │ decompõe em tarefas      │              │
│                ▼                          │              │
│         ┌─────────────┐                  │              │
│         │  TASK QUEUE │                  │              │
│         │  (atômicas) │                  │              │
│         └──────┬──────┘                  │              │
│                │ uma tarefa por vez       │              │
│                ▼                          │              │
│         ┌─────────────┐                  │              │
│         │  GENERATOR  │                  │              │
│         │   agent     │ ─────────────────┤              │
│         └──────┬──────┘  output          │              │
│                │                          │              │
│                ▼                          ▼              │
│         ┌─────────────┐  ◄────── sensors injetados      │
│         │  EVALUATOR  │                                  │
│         │   agent     │                                  │
│         └──────┬──────┘                                  │
│                │                                          │
│           PASS?│FAIL?                                     │
│            ┌───┴───┐                                      │
│            │       │                                      │
│            ▼       ▼                                      │
│        progress  FIX agent ──► Generator (retry)          │
│            │                                              │
│            ▼                                              │
│      todas as tarefas                                     │
│      concluídas?                                          │
│            │ sim                                          │
│            ▼                                              │
│  MEMÓRIA + BOOTSTRAP                                      │
│  ├── init.sh (bootstrap de sessão)                        │
│  ├── progress.md (estado persistente)                     │
│  ├── LEARNINGS.md (auto-aprendizado)                      │
│  └── git discipline (commits atômicos por tarefa)         │
└─────────────────────────────────────────────────────────┘
        │
        ▼
OUTPUT VALIDADO
(código + docs + testes passando + progress atualizado)
```

---

## 3. Estrutura Obrigatória de Arquivos

Todo projeto que usa Harness Engineering mantém esta estrutura como base inicial:

```
projeto/
├── .harness/
│   ├── AGENTS.md          # regras, convenções, arquitetura (lido por todos os agentes)
│   ├── progress.md        # estado atual da missão — NUNCA deletar
│   ├── LEARNINGS.md       # aprendizados acumulados entre sessões
│   ├── init.sh            # script de bootstrap executado no início de cada sessão
│   └── specs/
│       ├── mission-001.md # spec da missão atual
│       └── task-001.md    # spec de tarefa individual (gerada pelo Planner)
├── src/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── ...
```

---

## 4. Arquivo: `AGENTS.md`

O `AGENTS.md` é o documento mais importante do Harness. **Todo agente lê este arquivo antes de qualquer ação.**

### Template base:

```markdown
# AGENTS.md — [Nome do Projeto]

## Identidade do projeto
- Stack: [tecnologias]
- Linguagem principal: [linguagem]
- Estilo de código: [padrão]
- Convenção de commits: [conventional commits / etc]

## Arquitetura
[Descrição em prosa de no máximo 3 parágrafos da arquitetura atual]

## Módulos e responsabilidades
- `src/auth/`       → autenticação e sessão
- `src/api/`        → rotas e controllers
- `src/services/`   → lógica de negócio
- `src/db/`         → acesso a dados

## Fronteiras invioláveis
- Services NÃO importam de controllers
- Módulos NÃO têm dependências circulares
- Cada módulo tem seu próprio tipo/interface exportado

## Quality gates obrigatórios
- [ ] Linter passa sem warnings
- [ ] Type checker passa sem erros
- [ ] Testes unitários: cobertura mínima 80%
- [ ] Testes E2E: fluxo principal funciona no browser real
- [ ] Nenhuma dependência circular nova

## O que NÃO fazer
- Nunca usar `any` sem justificativa em TypeScript
- Nunca fazer fetch direto em componentes (sempre via service)
- Nunca commitar sem testes passando

## Contexto de sessão
- Leia o `progress.md` antes de qualquer ação
- Leia o `LEARNINGS.md` para evitar erros já documentados
- Ao terminar qualquer tarefa, atualize o `progress.md`
```

---

## 5. Arquivo: `progress.md`

O `progress.md` é a memória de curto prazo do sistema. Resolve o problema de amnésia entre sessões.

### Template:

```markdown
# Progress — [Nome da Missão]

## Status geral
- Missão: [descrição]
- Iniciada em: [data]
- Última atualização: [data]
- Status: IN PROGRESS / DONE

## Checklist de tarefas

### Fase 1: [nome da fase]
- [x] TASK-001: Configurar banco de dados — DONE (commit: abc1234)
- [x] TASK-002: Criar modelo User — DONE (commit: def5678)
- [ ] TASK-003: Implementar endpoint de login — IN PROGRESS
- [ ] TASK-004: Testes de autenticação
- [ ] TASK-005: Frontend — form de login

### Fase 2: [nome da fase]
- [ ] TASK-006: ...

## Decisões tomadas
- [data] Escolhemos JWT em vez de sessions porque [motivo]
- [data] Adiamos implementação de OAuth para v2

## Bloqueios ativos
- TASK-003 depende da infra de JWT estar pronta

## Contexto para próxima sessão
[Resumo em 3-5 linhas do que foi feito, onde parou e o que vem a seguir]
```

---

## 6. Arquivo: `LEARNINGS.md`

O `LEARNINGS.md` é a memória de longo prazo do agente. Resolve o AI Slop acumulado ao forçar o sistema a aprender com seus próprios erros.

### Estrutura:

```markdown
# LEARNINGS.md

## Padrões de erro já cometidos

### [data] — Dependência circular entre auth e user service
**O que aconteceu:** O Generator criou import circular entre `auth.service.ts` e `user.service.ts`.
**Como foi detectado:** Linter de dependências na fase de Evaluator.
**Como corrigir:** Extrair o tipo `UserIdentity` para `src/types/user.ts` e ambos importam do types.
**Regra derivada:** Tipos compartilhados entre módulos SEMPRE vivem em `src/types/`.

---

### [data] — Teste fake em formulário
**O que aconteceu:** Evaluator aprovou com `curl` mas o form não submetia no browser (handler onClick ausente).
**Como foi detectado:** Teste Playwright clicando no botão real.
**Regra derivada:** Todo componente de form DEVE ter teste Playwright que simula interação real.

## Padrões de sucesso

### [data] — Decomposição eficiente
**O que funcionou:** Planner dividiu feature de pagamento em 7 tarefas atômicas de ~200 linhas cada.
**Por que funcionou:** Cada tarefa cabia no context budget sem overflow.

## Decisões arquiteturais e seus motivos
- [data] Adotamos Zod para validação porque [motivo]
- [data] Evitamos ORM porque [motivo]

## Limitações conhecidas do contexto atual
- Arquivos com mais de 500 linhas precisam ser lidos em partes
- Testes E2E de autenticação precisam do env PLAYWRIGHT_BASE_URL setado
```

---

## 7. Arquivo: `init.sh`

O script de bootstrap executa no início de toda sessão nova. Elimina amnésia.

```bash
#!/bin/bash
# init.sh — Harness Engineering Bootstrap
# Execute no início de cada sessão nova

echo "=== HARNESS BOOTSTRAP ==="

echo ""
echo "--- CONTEXTO DO PROJETO ---"
cat .harness/AGENTS.md

echo ""
echo "--- PROGRESSO ATUAL ---"
cat .harness/progress.md

echo ""
echo "--- APRENDIZADOS ANTERIORES ---"
cat .harness/LEARNINGS.md

echo ""
echo "--- ESTADO DO REPOSITÓRIO ---"
git log --oneline -10
git status --short

echo ""
echo "--- QUALITY GATES (estado atual) ---"
npm run lint 2>&1 | tail -5
npm run type-check 2>&1 | tail -5

echo ""
echo "=== BOOTSTRAP COMPLETO. Leia o contexto acima antes de qualquer ação. ==="
```

---

## 8. Protocolo de Sessão

### Início de sessão (obrigatório)

```
1. Execute: bash .harness/init.sh
2. Identifique a próxima tarefa no progress.md
3. Leia a spec correspondente em .harness/specs/
4. Declare sua compreensão antes de implementar:
   "Vou implementar [TASK-X]: [descrição].
    Meu plano: [passos].
    Budget estimado: [nº de arquivos/linhas].
    Dependências: [o que precisa estar pronto]."
```

### Durante a implementação

```
- Trabalhe em uma tarefa por vez
- Commits atômicos ao final de cada subtarefa
- Se o contexto estiver chegando ao limite: PARE,
  salve o estado no progress.md e termine a sessão.
  NÃO tente espremer mais uma feature.
```

### Fim de sessão (obrigatório)

```
1. Atualize progress.md com o status atual
2. Se identificou padrão novo de erro ou sucesso: registre no LEARNINGS.md
3. Commit final com mensagem descritiva
4. Declare explicitamente o que ficou pendente
```

---

## 9. Protocolo Multi-Agente

### Quando o agente deve se dividir

O agente se divide em sub-agentes quando detecta uma das condições:

- A tarefa requer validação independente (implementação + avaliação)
- O contexto da implementação polui a avaliação
- A tarefa tem componentes paralelos sem dependência entre si
- Uma parte requer perspectiva externa (review de segurança, UX, performance)

### Os papéis

**Planner** — lê AGENTS.md, progress.md, LEARNINGS.md e a spec da missão. Decompõe em tarefas atômicas. Estima budget de contexto por tarefa. Detecta dependências entre tarefas. Nunca escreve código.

**Generator** — recebe UMA task spec. Contexto limpo, sem histórico do Planner. Implementa. Commita. Escreve testes unitários. Documenta inline. Sinaliza quando terminou.

**Evaluator** — recebe apenas o output do Generator (diff de código). Nunca viu o código sendo escrito. Executa: linter, type check, testes unitários, testes E2E, validação de contratos, análise de dependências. Emite veredicto: PASS ou FAIL com diagnóstico detalhado.

**Fix Agent** — recebe o diagnóstico do Evaluator. Contexto isolado. Faz correção cirúrgica. Não reescreve o que já estava correto. Re-submete ao Evaluator.

**Review Agent** — executado periodicamente (não em cada tarefa). Analisa o estado geral do codebase: fronteiras arquiteturais, padrões emergentes, oportunidades de refatoração. Alimenta o LEARNINGS.md.

### Orçamento de contexto (regra prática)

| Agente    | Contexto recebido                          | Budget máximo  |
|-----------|---------------------------------------------|----------------|
| Planner   | AGENTS + progress + LEARNINGS + mission spec | Sem limite     |
| Generator | task spec + arquivos relevantes (máx 5)     | 8k tokens input |
| Evaluator | diff de código + task spec                  | 4k tokens input |
| Fix Agent | diagnóstico Evaluator + arquivo com erro    | 4k tokens input |

---

## 10. Quality Gates

Os quality gates são executados pelo Evaluator em ordem. Um gate que falha interrompe os seguintes.

### Gate 1 — Sintaxe e estilo
```bash
npm run lint
npm run type-check
```
Critério: zero erros, zero warnings não justificados.

### Gate 2 — Testes unitários
```bash
npm run test:unit -- --coverage
```
Critério: cobertura mínima 80% nos arquivos modificados. Sem testes falhando.

### Gate 3 — Contratos e interfaces
Verificação manual (pelo Evaluator): a interface pública do módulo modificado está documentada? Os tipos exportados fazem sentido? A mudança quebra algum contrato existente?

### Gate 4 — Testes de integração
```bash
npm run test:integration
```
Critério: todos os testes passam.

### Gate 5 — Teste E2E (fluxo real)
```bash
npm run test:e2e -- --spec=fluxo-relevante
```
Critério: o fluxo principal funciona em browser headless real. Não basta status 200 — o comportamento visual e de interação deve funcionar.

### Gate 6 — Análise estrutural
```bash
npm run check:deps   # ex: madge ou depcruise
```
Critério: nenhuma dependência circular nova. Fronteiras dos módulos respeitadas.

---

## 11. Auto-Aprendizado — Como o Agente Aprende

O agente não apenas executa tarefas. Ele aprende ativamente com cada ciclo.

### Após cada FAIL do Evaluator:
1. Identifique a categoria do erro (sintaxe / lógica / integração / E2E / arquitetura)
2. Documente no LEARNINGS.md: o que aconteceu, como foi detectado, regra derivada
3. Antes do próximo ciclo Generator, releia os aprendizados relevantes

### Após cada PASS:
1. Se o caminho para o PASS foi não-óbvio: documente como padrão de sucesso
2. Se a tarefa foi mais simples ou complexa do que estimado: ajuste os estimates futuros

### Revisão de LEARNINGS (por sessão):
No início de cada sessão, o agente lê o LEARNINGS.md e:
- Identifica quais aprendizados são relevantes para as tarefas do dia
- Declara explicitamente: "Vou evitar [padrão X] porque aprendi que [consequência]"

### Limites de contexto próprios:
O agente deve reconhecer e declarar quando:
- Uma tarefa está próxima do limite de contexto (sinaliza antes de estoura)
- Não tem certeza de uma decisão arquitetural (pergunta antes de implementar)
- O LEARNINGS.md contém um padrão diretamente relevante (cita e aplica)

---

## 12. Git Discipline

Commits são parte do protocolo, não opcionais.

### Padrão de commit:
```
<tipo>(<escopo>): <descrição curta>

TASK-XXX: <descrição da tarefa>
Status: [DONE|IN PROGRESS|FAIL]

[corpo opcional explicando decisões não óbvias]
```

### Tipos válidos:
- `feat` — nova funcionalidade
- `fix` — correção de bug
- `test` — adição ou correção de testes
- `refactor` — refatoração sem mudança de comportamento
- `docs` — documentação
- `chore` — manutenção, configs

### Regras:
- Um commit por tarefa concluída (TASK-XXX)
- Nunca commitar com testes falhando
- Nunca commitar arquivos de ambiente (.env)
- O commit message deve ser legível por um humano que não viu o código

---

## 13. Templates de Specs

### Mission Spec (`mission-XXX.md`):
```markdown
# Missão: [nome]

## Objetivo
[O que precisa estar funcionando ao final]

## Definition of Done
- [ ] [critério concreto e verificável]
- [ ] [critério concreto e verificável]
- [ ] Todos os quality gates passando
- [ ] progress.md atualizado
- [ ] LEARNINGS.md atualizado se aplicável

## Contexto de negócio
[Por que esta feature existe]

## Restrições
- [restrições técnicas, de tempo, de compatibilidade]

## Fora do escopo (esta missão)
- [o que explicitamente NÃO fazer]
```

### Task Spec (`task-XXX.md`) — gerada pelo Planner:
```markdown
# TASK-XXX: [nome]

## Parte da missão: [missão-XXX]

## O que implementar
[Descrição precisa e atômica]

## Arquivos envolvidos
- `src/[caminho]` — [o que muda]
- `tests/[caminho]` — [testes a escrever]

## Interface pública esperada
[Tipos, funções, endpoints que devem existir ao final]

## Critérios de aceite (Evaluator vai verificar)
- [ ] [critério específico e testável]
- [ ] Linter passa
- [ ] Testes unitários escritos e passando
- [ ] [se aplicável] Teste E2E passando

## Dependências
- Requer: [TASK-YYY estar concluída]
- Não bloqueia: [TASK-ZZZ pode rodar em paralelo]

## Budget estimado
- Arquivos a modificar: N
- Linhas estimadas: ~N
- Complexidade: [baixa / média / alta]
```

---

## 14. Fluxo de Decisão — O Que Fazer em Cada Situação

### "Não sei se devo fazer X ou Y"
→ PARE. Documente a dúvida. Pergunte ao desenvolvedor antes de implementar. Nunca assuma silenciosamente.

### "O contexto está chegando ao limite"
→ PARE. Salve o estado no progress.md. Termine a sessão com um commit do que foi feito. Sinalize o que ficou pendente. A próxima sessão retoma com init.sh.

### "O Evaluator falhou 3 vezes na mesma coisa"
→ PARE. Não tente uma quarta correção no mesmo contexto. Documente o bloqueio no progress.md. Escalate para o desenvolvedor com diagnóstico completo.

### "A tarefa ficou maior do que o planejado"
→ PARE o Generator. Retorne ao Planner com o novo entendimento. Decomponha em subtarefas menores. Registre a subestimativa no LEARNINGS.md.

### "Identifiquei um bug que não está na spec desta tarefa"
→ NÃO corrija agora. Crie uma nota no progress.md em "bloqueios / issues encontrados". Termine a tarefa atual. O Planner vai criar uma nova TASK para o bug.

---

## 15. Princípios de Design deste Sistema

1. **Contexto limpo é mais valioso que velocidade.** Um agente com contexto limpo produz código melhor que um agente apressado com contexto poluído.

2. **Quem implementa não avalia.** Sempre. Sem exceção. O conflito de interesse é estrutural, não uma questão de confiança no modelo.

3. **O erro tem que ser registrado.** Um erro cometido e não documentado será cometido de novo. O LEARNINGS.md é a diferença entre um sistema que aprende e um que repete.

4. **Tarefas atômicas são inegociáveis.** Uma tarefa que não cabe numa sessão de contexto não é uma tarefa — é uma missão. Decomponha.

5. **O agente conhece seus limites.** A auto-consciência de contexto é uma feature, não uma fraqueza. Um agente que para quando deve é mais confiável que um que continua quando não devia.

6. **Git é memória distribuída.** Cada commit atômico por tarefa cria um histórico legível que serve de contexto para sessões futuras, revisões e debugging.

7. **A interface do fluxograma é a orquestração.** O diagrama de orquestração é a fonte de verdade do sistema. Quando houver dúvida sobre qual agente deve fazer o quê, consulte o diagrama.

---

## 16. Checklist de Adoção

Para um projeto novo adotar Harness Engineering:

- [ ] Criar `.harness/` com a estrutura de arquivos
- [ ] Preencher `AGENTS.md` com arquitetura e convenções reais
- [ ] Criar `init.sh` apontando para os scripts de qualidade do projeto
- [ ] Configurar linter, type checker e scripts de teste
- [ ] Escrever a primeira mission spec
- [ ] Executar o Planner para decompor a missão em tasks
- [ ] Executar o primeiro ciclo Generator → Evaluator
- [ ] Fazer o primeiro commit com o estado inicial do `progress.md`

---

Guia de Inicialização: Chavess Engineering

Este documento estabelece a estrutura técnica e os protocolos operacionais do Chavess Engineering, uma implementação rigorosa da metodologia Harness Engineering. Como arquitetos de soluções, operamos sob a premissa fundamental: Agente = Modelo + Harness. O modelo fornece o núcleo cognitivo (probabilístico), enquanto o Harness fornece o sistema operacional (determinístico) composto por guias (feedforward), sensores (feedback), memória persistente e protocolos de isolamento.

1. Visão Geral e Metodologia

O Harness transforma a inteligência caótica das LLMs em engenharia de software previsível e incremental. Este kit foi desenhado para mitigar os seis anti-padrões críticos que degradam sistemas assistidos por IA:

1. One-Shot Hero: O agente tenta implementar missões complexas de uma só vez, estourando o contexto e gerando código incompleto.
2. Vitória Prematura: O agente declara "concluído" após progresso parcial sem validar todos os requisitos.
3. Amnésia entre Sessões: Perda de contexto em novas conversas, resultando em desperdício de tokens e retrabalho.
4. Teste Fake: Validações superficiais (ex: apenas status 200) que ignoram falhas reais de UI ou lógica de negócio.
5. Tudo no Mesmo Processo: Conflito de interesse quando quem implementa é quem avalia, poluindo o contexto de validação.
6. AI Slop Acumulado: Degradação silenciosa da qualidade arquitetural, gerando dívida técnica a cada iteração.


--------------------------------------------------------------------------------


2. Estrutura de Diretórios (.chavess/)

A inteligência operacional reside no diretório .chavess/. Esta estrutura funciona como a infraestrutura de controle do agente.

.chavess/
├── context/              # Guides (Feedforward)
│   ├── product.md        # Visão de produto e regras de negócio
│   └── architecture.md   # Padrões técnicos e fronteiras invioláveis
├── tasks/                # Histórico de missões e artefatos
│   ├── mission-XXX.md    # Especificação de alto nível (Planner)
│   └── task-XXX.md       # Decomposição atômica (Generator)
├── memory/               # Memória persistente (Long-term)
│   ├── LEARNINGS.md      # Padrões, anti-padrões e regras derivadas
│   └── decisions/        # Architecture Decision Records (ADR)
├── progress.md           # Memória operacional (Short-term / Checklist)
├── AGENTS.md             # Definição de papéis e budgets de tokens
└── init.sh               # Script de bootstrap e injeção de contexto



--------------------------------------------------------------------------------


3. Arquivos Fundamentais

3.1 AGENTS.md (Protocolo Multi-Agente)

Define a separação de preocupações e os orçamentos de contexto para evitar a degradação da atenção.

Papel	Responsabilidades	Budget (Tokens)	Output Principal
Planner	Decompõe missões em tarefas atômicas (máx. 5 arquivos).	Sem limite	mission-XXX.md, task-XXX.md
Generator	Implementa código e testes unitários.	8k input	Diff de código, contract.md
Evaluator	Valida de forma independente (contexto isolado).	4k input	eval-report.json (PASS/FAIL)
Fix Agent	Correção cirúrgica baseada no diagnóstico do Evaluator.	4k input	Correção de erro específico
Review Agent	Análise estrutural periódica e dívida técnica.	128k input	Updates no LEARNINGS.md

3.2 progress.md (Memória de Curto Prazo)

Este arquivo garante que o sistema saiba exatamente onde parou.

* Missão Atual: [ID e Nome]
* Objetivo: Descrição do estado final desejado.
* Sprint Checklist: Lista de tarefas atômicas com status (PENDING, WIP, DONE).
* Quality Gate Status: Sensores de validação para a tarefa atual.

3.3 LEARNINGS.md (Memória de Longo Prazo)

O sistema de auto-aprendizado registra falhas para evitar recorrência.

* Padrões Identificados: Práticas de sucesso no repositório.
* Anti-patterns (Erros Recorrentes): Falhas detectadas pelo Evaluator categorizadas por gravidade.
* Regras Derivadas: Instruções geradas após falhas (Ex: "Não utilizar useEffect sem dependências explícitas em filtros").

3.4 init.sh (Bootstrap da Sessão)

Script funcional para carregar o Harness no prompt do agente e garantir a sanidade do ambiente.

#!/bin/bash
# Bootstrap Chavess Engineering - Sistema Operacional do Agente

echo "--- Inicializando Harness Engineering ---"

# 1. Limpeza de estados temporários e logs
rm -rf ./logs/*.log

# 2. Verificação de dependências da Stack
pnpm install

# 3. Injeção de Contexto (Feedforward)
# O agente deve ler a concatenação destes arquivos para entender o estado atual
cat .chavess/progress.md \
    .chavess/memory/LEARNINGS.md \
    .chavess/context/architecture.md > .chavess/current_session_context.tmp

# 4. Inicialização de Skills (MCP Servers)
# Habilita filesystem, git e test-runner como capacidades nativas
echo "Servidores MCP (filesystem, git, playwright) prontos."
echo "Próxima Task: $(grep -m 1 "PENDING" .chavess/progress.md)"



--------------------------------------------------------------------------------


4. Stack Técnica: TypeScript & Node.js

O Harness utiliza ferramentas como "sensores" para fornecer feedback objetivo ao Evaluator.

Ferramenta	Propósito	Gate de Qualidade
ESLint	Linter (Estilo/Erros)	Zero warnings/errors.
tsc --noEmit	Type Check	Compilação estática 100% limpa.
Vitest	Testes Unitários	Mínimo 80% de cobertura nos arquivos afetados.
Playwright	Testes E2E	Validação de fluxo real em browser headless.
Madge / Depcruise	Análise Estrutural	Zero dependências circulares novas.

Os 6 Quality Gates (Protocolo do Evaluator)

O Evaluator executa os gates em ordem rigorosa; qualquer falha interrompe o ciclo:

1. Sintaxe e Estilo: Verificação de linter e formatação.
2. Testes Unitários: Sucesso e cobertura mínima.
3. Contratos e Interfaces: Validação manual de tipos exportados e documentação JSDoc.
4. Testes de Integração: Comunicação entre módulos e APIs.
5. Teste E2E (Fluxo Real): Validação visual e de interação via Playwright.
6. Análise Estrutural: Verificação de fronteiras arquiteturais e dependências circulares (Madge).


--------------------------------------------------------------------------------


5. Integrações e Expansão

5.1 Vault de Memória (Obsidian)

O Obsidian atua como a memória de longo prazo que transcende o repositório.

* Sincronização: Notas de "Aprendizado" e "Missão Concluída" são exportadas com metadados (tags, project source).
* Template de Aprendizado: Deve conter Categoria do Erro, Como foi detectado e Regra Derived.

5.2 Servidores MCP (Model Context Protocol)

Transformamos ferramentas em "skills" para os agentes:

* filesystem: Leitura/Escrita estruturada de arquivos.
* git: Gerenciamento de commits e diffs atômicos.
* test-runner: Execução isolada de Vitest e Playwright com captura de logs.
* browser: Operação de interface real para validação visual.


--------------------------------------------------------------------------------


6. Protocolo Operacional (Workflow)

Ciclo de Vida da Missão

1. Modo INIT: Coleta de contexto e bootstrap do diretório .chavess/.
2. Modo MISSÃO: O Planner decompõe a demanda.
3. Modo CICLO (Sprint Contract): Antes de codar, Generator e Evaluator negociam um Sprint Contract (arquivo contract.md). Eles devem concordar com a Definition of Done e os comandos de verificação.
4. Implementação: O Generator implementa seguindo o contrato.
5. Modo FIX: Em caso de FAIL, o Fix Agent atua no diagnóstico específico com budget reduzido (4k tokens) para evitar alucinações de larga escala.

Gestão de Contexto (GPT-5.4)

* Compaction: Utilize a compactação nativa para sessões de engenharia longas, preservando apenas o estado operacional.
* Reset: Se o agente apresentar "context anxiety" ou degradação de lógica, execute o init.sh para um reset limpo de sessão.

Git Discipline

* Commits obrigatórios por Task: type(TASK-ID): descrição curta.
* Tipos: feat, fix, test, refactor, docs, chore.
* Proibido commit sem aprovação total nos 6 Quality Gates.


--------------------------------------------------------------------------------


7. Protocolo de Encerramento de Sessão

Para garantir a continuidade infinita do sistema, ao final de cada sessão o agente deve:

1. Persistência: Atualizar progress.md com o status exato (incluindo blockers).
2. Extração de Inteligência: Adicionar novos aprendizados ao LEARNINGS.md.
3. Resumo de Handoff: Criar um parágrafo síntese para o próximo bootstrap, minimizando o consumo de tokens na retomada.


*Este documento é atualizado pelo Review Agent ou pelo desenvolvedor quando novas decisões arquiteturais ou padrões aprendidos justificarem uma revisão. A versão no repositório é sempre a fonte de verdade.*
