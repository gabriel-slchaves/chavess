# AGENTS.md — [Nome do Projeto]
Gerado em: [data]
[Se migração: "Migrado para Harness Engineering em: [data] | Estado na migração: [honesto]"]

## Identidade do projeto
- Descrição: [1 frase clara]
- Stack: [tecnologias principais]
- Linguagem principal: [linguagem]
- Convenção de commits: conventional commits
- Cobertura mínima: 80%

## Arquitetura atual
[2-3 parágrafos descrevendo como o sistema está organizado.
Para projeto novo: descrever a intenção de design.
Para projeto existente: descrever como está, não como deveria ser.]

## Módulos e responsabilidades
- `src/[módulo]/` — [o que faz, em 1 linha]
- `src/[módulo]/` — [o que faz, em 1 linha]
[Seja específico. Genérico não ajuda o agente.]

## Débitos técnicos conhecidos
[Só para projetos em migração. Seja honesto.]
- [débito 1]: [impacto] — planejado para Fase [N]
- (nenhum identificado ainda) — se projeto novo

## Fronteiras invioláveis
- Services NÃO importam de controllers/handlers
- Módulos NÃO têm dependências circulares
- Cada módulo exporta seus próprios tipos
- [adicionar regras específicas da stack e projeto]

## Quality gates (executados pelo Evaluator)
- [ ] Linter passa sem warnings
- [ ] Type checker passa sem erros
- [ ] Cobertura mínima 80% nos arquivos modificados
- [ ] Testes E2E passando (fluxo principal)
- [ ] Nenhuma dependência circular nova

## O que NÃO fazer
[Lista específica e acionável. Não "não escreva código ruim".]
- NÃO misturar lógica de negócio com queries de banco
- NÃO criar arquivos de mais de 300 linhas sem justificativa
- [adicionar antipadrões já encontrados no projeto]

## Integrações externas
[Listar APIs, webhooks, serviços de terceiros. Citar qual módulo é responsável.]

## Contexto de sessão — ler sempre
1. Execute `bash .harness/init.sh`
2. Leia o `progress.md` e identifique a próxima tarefa
3. Leia o `LEARNINGS.md` antes de implementar qualquer coisa
4. Ao final de cada tarefa, atualize `progress.md`
```

---

## Exemplo: Node.js + TypeScript + PostgreSQL

```markdown
# AGENTS.md — TaskFlow API
Gerado em: 2025-01-10

## Identidade do projeto
- Descrição: API REST de gestão de tarefas com autenticação JWT
- Stack: Node.js 20, TypeScript 5, Fastify, PostgreSQL 16, Prisma ORM
- Linguagem principal: TypeScript
- Convenção de commits: conventional commits
- Cobertura mínima: 80%

## Arquitetura atual
A API segue arquitetura em camadas: Routes → Controllers → Services → Repositories.
Autenticação é tratada por middleware Fastify, injetado nas rotas protegidas.
Cada entidade de domínio (Task, User, Project) tem seu próprio módulo com as 4 camadas.

## Módulos e responsabilidades
- `src/modules/tasks/` — CRUD de tarefas, atribuição, status lifecycle
- `src/modules/users/` — autenticação, perfil, permissões
- `src/modules/projects/` — agrupamento de tarefas, membros
- `src/shared/middleware/` — auth, rate limiting, error handling
- `src/shared/database/` — cliente Prisma, migrations, seeds

## Fronteiras invioláveis
- Services NÃO importam de outros Services diretamente — use eventos ou injeção
- Repositories retornam APENAS tipos Prisma, nunca tipos de API
- Controllers NÃO contêm lógica de negócio — apenas validação e delegação

## Quality gates
- [ ] `npm run lint` sem warnings
- [ ] `npm run typecheck` sem erros
- [ ] `npm run test:unit` cobertura ≥ 80%
- [ ] `npm run test:e2e` fluxo de tasks passando
- [ ] `npx madge --circular src/` retorna vazio

## O que NÃO fazer
- NÃO usar `any` em TypeScript — use `unknown` + type guard
- NÃO fazer queries SQL raw fora de `src/shared/database/`
- NÃO retornar senha ou token interno em responses de API
```

---

## Exemplo: Python + FastAPI + SQLAlchemy

```markdown
# AGENTS.md — DataPipeline
Gerado em: 2025-01-10

## Identidade do projeto
- Descrição: Pipeline de ingestão e transformação de dados de e-commerce
- Stack: Python 3.12, FastAPI, SQLAlchemy 2, PostgreSQL, Celery, Redis
- Linguagem principal: Python
- Convenção de commits: conventional commits
- Cobertura mínima: 80%

## Arquitetura atual
O sistema divide-se em: API FastAPI (endpoints de trigger e status) + Workers Celery
(processamento assíncrono) + Camada de transformação (pipeline de dados).
Cada fonte de dados tem seu próprio conector em `src/connectors/`.

## Módulos e responsabilidades
- `src/api/` — endpoints FastAPI, schemas Pydantic
- `src/workers/` — tasks Celery, orquestração de pipeline
- `src/connectors/` — integrações externas (Shopify, WooCommerce, CSV)
- `src/transforms/` — lógica de normalização e transformação
- `src/models/` — modelos SQLAlchemy, migrations Alembic

## Fronteiras invioláveis
- Connectors NÃO fazem transformação — apenas extração e validação de schema
- Workers NÃO acessam banco diretamente — usam services
- API NÃO dispara lógica de negócio — apenas enfileira tasks

## Quality gates
- [ ] `ruff check .` sem erros
- [ ] `mypy src/` sem erros
- [ ] `pytest --cov=src tests/unit/` cobertura ≥ 80%
- [ ] `pytest tests/integration/` passando
- [ ] `pydeps src/ --no-output --show-cycles` retorna vazio
```

---

## Exemplo: Projeto Existente com Débitos (Migração)

```markdown
# AGENTS.md — LegacyShop
Migrado para Harness Engineering em: 2025-01-10
Estado na migração: Fase 1 (documentação). Cobertura atual: 12%. Sem linter configurado.

## Identidade do projeto
- Descrição: E-commerce próprio com catálogo, carrinho e checkout
- Stack: PHP 8.1, Laravel 10, MySQL 8, Vue.js 3
- Linguagem principal: PHP
- Convenção de commits: nenhuma definida ainda (meta: Fase 2)
- Cobertura mínima: 80% (atual: 12% — meta progressiva por Fase)

## Arquitetura atual
O projeto usa estrutura MVC do Laravel com alguns Controllers muito grandes
(OrderController tem 800 linhas). A lógica de negócio está parcialmente nos
Controllers e parcialmente em classes Service criadas ad-hoc. Não há camada
de Repository — queries Eloquent estão diretamente nos Controllers.

## Débitos técnicos conhecidos
- Controllers com responsabilidade múltipla: impacta manutenção — Fase 3
- Ausência de testes unitários (apenas 3 testes de fumaça): risco alto — Fase 3
- Queries N+1 em listagem de produtos: impacta performance — Fase 2

## Fronteiras invioláveis
- NENHUMA lógica nova nos Controllers — criar/usar Services
- Toda query nova deve ter eager loading explícito (sem N+1)
- [Demais fronteiras serão adicionadas conforme Fase 2]

## Quality gates (em implantação progressiva)
- [ ] `php artisan test` passando (atual: 3/3)
- [ ] `./vendor/bin/phpstan analyse` — AINDA NÃO CONFIGURADO (meta: Fase 2)
- [ ] Cobertura ≥ 80% módulos modificados — PARCIAL (meta: Fase 3)

## O que NÃO fazer
- NÃO adicionar lógica em Controllers — sem exceções
- NÃO criar migrations sem rollback definido
- NÃO remover os 3 testes existentes "para simplificar"
```