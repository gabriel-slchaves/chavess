---
name: harness-transform
description: >
  Transforma qualquer projeto — novo ou em andamento — na metodologia Harness Engineering.
  Faz diagnóstico do estado atual, gera todos os arquivos do harness (.harness/AGENTS.md,
  progress.md, LEARNINGS.md, init.sh, specs/) e cria um plano de migração progressiva
  quando o projeto já existe.

  Use esta skill sempre que o usuário pedir para "transformar", "migrar", "converter",
  "adaptar" ou "aplicar harness" a um projeto existente. Também use quando o usuário
  disser "quero usar harness no meu projeto", "como adapto meu projeto ao harness",
  "meu projeto já existe, como entro no harness", "bootstrapar projeto existente",
  ou qualquer variação de onboarding de projeto novo ou legado para o Harness Engineering.
  Se o usuário mencionar "harness" junto com um projeto concreto, use esta skill.
---

# Harness Transform — Skill

## O que esta skill faz

Guia a **transformação completa** de qualquer projeto para o Harness Engineering,
cobrindo dois cenários distintos:

| Cenário | Gatilho | Abordagem |
|---------|---------|-----------|
| **Projeto novo** | Sem código ainda | INIT direto: estrutura + harness juntos |
| **Projeto em andamento** | Código existente | AUDIT → GAP → MIGRATE progressivo |

**Princípio:** Não reescrever o que existe. O harness se encaixa *ao redor* do projeto,
não substitui o que já funciona.

---

## Passo 1 — Diagnóstico inicial

Antes de qualquer arquivo, identifique o estado do projeto.

### 1.1 Perguntas obrigatórias (faça todas de uma vez)

```
1. O projeto já tem código? (sim → Modo MIGRATE | não → Modo INIT)
2. Qual é o nome e objetivo do projeto? (1 frase)
3. Stack principal? (linguagem, framework, banco, frontend se houver)
4. Existe CI/CD configurado? Qual? (GitHub Actions, Bitbucket, etc.)
5. Tem testes? (nenhum / alguns unitários / integração / e2e)
6. Tem linter/formatter configurado? Qual?
7. Tem múltiplos colaboradores ou é projeto solo?
```

### 1.2 Leitura do projeto existente (se Modo MIGRATE)

Se o usuário compartilhar a estrutura de pastas ou arquivos, analise:

- [ ] Identificar a estrutura de pastas atual
- [ ] Detectar convenções já em uso (commit patterns, nomenclatura)
- [ ] Mapear o que existe de testes, lint, CI
- [ ] Identificar fronteiras entre módulos (ou ausência delas)
- [ ] Listar débitos técnicos óbvios

Consulte `references/audit-checklist.md` para o checklist detalhado de auditoria.

---

## Passo 2 — Modo INIT (projeto novo)

Se não há código, crie tudo junto. Execute em ordem:

### 2.1 Criar estrutura de diretórios

```
projeto/
├── .harness/
│   ├── AGENTS.md
│   ├── progress.md
│   ├── LEARNINGS.md
│   ├── init.sh
│   └── specs/
│       └── .gitkeep
├── src/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
└── [arquivos de config da stack: package.json, pyproject.toml, etc.]
```

### 2.2 Preencher AGENTS.md

Use as informações coletadas no Passo 1. Consulte `references/agents-template.md`
para o template completo com exemplos por stack.

### 2.3 Criar init.sh

Adapte os comandos de quality gate à stack identificada.
Consulte `references/stacks.md` para os comandos corretos por linguagem.

### 2.4 Criar progress.md e LEARNINGS.md

Use os templates de `references/templates.md`.

### 2.5 Orientar próximos passos

Após criar os arquivos, oriente:
```
✅ Harness criado.
Próximo passo: rode `bash .harness/init.sh` para validar.
Quando tiver a primeira feature, use o ciclo Planner → Generator → Evaluator.
```

---

## Passo 3 — Modo MIGRATE (projeto existente)

Nunca destrua o que existe. Aplique o harness de forma progressiva.

### 3.1 Gerar relatório de auditoria (GAP Analysis)

Produza um relatório estruturado com:

```markdown
## GAP Analysis — [Nome do Projeto]

### O que já existe (manter)
- [listar estruturas, convenções, ferramentas já instaladas]

### O que falta (adicionar)
- [ ] .harness/AGENTS.md — documenta arquitetura e fronteiras
- [ ] .harness/progress.md — rastreia missões e tarefas
- [ ] .harness/LEARNINGS.md — memória de padrões
- [ ] .harness/init.sh — bootstrap de sessão
- [ ] Cobertura de testes < 80% nos módulos principais (se aplicável)
- [ ] [outros gaps identificados]

### O que adaptar (ajustar sem reescrever)
- [ex: "commits sem conventional commits → adicionar commitlint"]
- [ex: "testes espalhados → reorganizar em unit/ integration/ e2e/"]

### Risco de migração: BAIXO / MÉDIO / ALTO
[Justificativa em 1-2 linhas]
```

### 3.2 Plano de migração em fases

Divida a migração em no máximo 3 fases:

**Fase 1 — Documentar (sem tocar em código):**
- Criar `.harness/AGENTS.md` descrevendo o que *já existe*
- Criar `.harness/progress.md` com as tarefas atuais pendentes
- Criar `.harness/LEARNINGS.md` registrando débitos conhecidos
- Criar `.harness/init.sh` adaptado à stack existente
- **Critério de conclusão:** `bash .harness/init.sh` roda sem erro

**Fase 2 — Instrumentar (adicionar observabilidade):**
- Instalar/configurar linter se ausente
- Instalar/configurar type checker se ausente  
- Criar estrutura de testes se inexistente (sem escrever testes ainda)
- Adicionar quality gates básicos ao `init.sh`
- **Critério de conclusão:** quality gates rodam (podem falhar, mas rodam)

**Fase 3 — Elevar qualidade (progressivo):**
- Escrever testes para os módulos mais críticos primeiro
- Refatorar módulos com fronteiras quebradas (uma de cada vez, como missão separada)
- **Critério de conclusão:** quality gates passando nos módulos principais

### 3.3 Gerar AGENTS.md a partir do código existente

Ao criar o AGENTS.md de um projeto existente, seja descritivo do que *é*,
não do que *deveria ser*. Seções obrigatórias:

```markdown
# AGENTS.md — [Nome do Projeto]
Migrado para Harness Engineering em: [data]
Estado na migração: [descrever honestamente]

## Identidade do projeto
## Arquitetura atual (como está, não como deveria ser)
## Módulos e responsabilidades
## Débitos técnicos conhecidos (honesto e específico)
## Fronteiras invioláveis (as que já existem + as que estamos adicionando)
## Quality gates
## O que NÃO fazer
## Contexto de sessão — ler sempre
```

Consulte `references/agents-template.md` para exemplos completos.

### 3.4 Adaptar init.sh ao projeto existente

O `init.sh` de um projeto existente deve incluir comandos que *já funcionam*
na stack atual. Não adicionar comandos que vão quebrar o bootstrap.

Adicione um bloco de aviso se algum gate ainda está falhando:

```bash
echo "⚠️  GATES EM IMPLANTAÇÃO:"
echo "   - Cobertura: ainda abaixo de 80% (meta: Fase 3)"
echo "   - E2E: não configurado (meta: Fase 3)"
```

---

## Passo 4 — Entregar os arquivos

Após gerar tudo, apresente na seguinte ordem:

1. **GAP Analysis** (se Modo MIGRATE) — para validação antes de criar arquivos
2. **`.harness/AGENTS.md`** — o mais importante, peça confirmação do usuário
3. **`.harness/init.sh`** — adaptado à stack
4. **`.harness/progress.md`** — com estado atual + próximas tarefas já mapeadas
5. **`.harness/LEARNINGS.md`** — com débitos registrados (se MIGRATE)
6. **Plano de migração por fases** (se MIGRATE) — como um checklist acionável

### Regra de entrega

> Sempre gere os arquivos como blocos de código prontos para copiar/colar,
> com o caminho do arquivo no cabeçalho. Exemplo:
>
> ```
> # .harness/AGENTS.md
> [conteúdo]
> ```

Se tiver acesso ao filesystem, crie os arquivos diretamente e use `present_files`.

---

## Passo 5 — Orientação pós-migração

Sempre termine com:

```
## Próximos passos

1. Copie os arquivos gerados para seu projeto
2. Execute: bash .harness/init.sh
3. Se algo falhar no init.sh, corrija antes de prosseguir
4. Para a primeira feature: use o ciclo Planner → Generator → Evaluator
   (a skill harness-engineering detalha esse ciclo)
5. [Se MIGRATE — Fase 2]: instale as ferramentas listadas no GAP Analysis
```

---

## Referências — quando ler

| Situação | Arquivo |
|----------|---------|
| Auditoria detalhada de projeto existente | `references/audit-checklist.md` |
| Template completo do AGENTS.md com exemplos | `references/agents-template.md` |
| Comandos de quality gate por stack | `references/stacks.md` |
| Templates de progress.md e LEARNINGS.md | `references/templates.md` |