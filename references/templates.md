progress.md — Projeto Novo

# Progress — [Nome do Projeto]

## Status geral
- Projeto: [descrição em 1 frase]
- Iniciado em: [data]
- Última atualização: [data]
- Status: SETUP

## Harness instalado em: [data]

## Próximas missões planejadas
- [ ] [Missão 1 — ex: "Setup inicial da API com autenticação"]
- [ ] [Missão 2 — ex: "CRUD de usuários"]

## Decisões tomadas
- [data] Escolhido [tecnologia] porque [motivo]

## Contexto para próxima sessão
Projeto recém-criado. Executar init.sh para validar setup.
Primeira tarefa: [descrever aqui].

-------------------------------------------------------------------------------------------------------------------------------------------

progress.md — Projeto em Migração

# Progress — [Nome do Projeto] (Migração Harness)

## Status geral
- Projeto: [descrição]
- Migração iniciada em: [data]
- Última atualização: [data]
- Status: FASE 1 — Documentação

## Fases de migração

### Fase 1 — Documentar (sem tocar em código)
- [x] AGENTS.md criado — [data]
- [x] progress.md criado — [data]
- [x] LEARNINGS.md criado — [data]
- [x] init.sh criado e validado — [data]
- [ ] Critério de conclusão: `bash .harness/init.sh` roda sem erro

### Fase 2 — Instrumentar (tooling de qualidade)
- [ ] Linter instalado e configurado
- [ ] Type checker instalado
- [ ] Estrutura de testes criada
- [ ] Quality gates adicionados ao init.sh
- [ ] Critério: gates rodam (podem falhar, mas rodam)

### Fase 3 — Elevar qualidade (progressivo)
- [ ] Testes escritos para módulo mais crítico: [nome]
- [ ] [Próximos módulos conforme forem sendo trabalhados]
- [ ] Critério: gates passando nos módulos principais

## Issues encontrados na auditoria
[Listar os débitos do GAP Analysis aqui para rastreamento]

## Decisões tomadas
- [data] Iniciada migração. Risco avaliado: [BAIXO/MÉDIO/ALTO]

## Contexto para próxima sessão
Fase 1 concluída / em andamento. Próximo: [ação específica].

-------------------------------------------------------------------------------------------------------------------------------------------

LEARNINGS.md — Projeto Novo

# LEARNINGS.md — [Nome do Projeto]
Gerado em: [data]

## Stack principal
- [linguagem] [versão] — [características principais]
- [framework] [versão] — [padrão de arquitetura]
- [banco de dados] [versão] — [modelo de acesso]
- [outras tecnologias]

## Padrões de arquitetura
- [padrão] — [como é aplicado no projeto]
- [padrão] — [como é aplicado no projeto]

## Convenções de código
- Nomenclatura: [ex: camelCase para funções, PascalCase para classes]
- Formatação: [ex: Prettier configurado com X regras]
- Comentários: [ex: JSDoc para funções públicas, comentários curtos para lógica complexa]

## Integrações externas
- [API/serviço] — [endpoint principal] — [autenticação]
- [API/serviço] — [endpoint principal] — [autenticação]

## Padrões de teste
- Unitários: [framework] — [mock strategy]
- Integração: [framework] — [database strategy]
- E2E: [framework] — [browser strategy]

## Quality gates
- Linter: [ferramenta] — [configuração]
- Type checker: [ferramenta] — [configuração]
- Cobertura: [mínimo]% — [ferramenta]

## O que NÃO fazer
- [regra específica do projeto]
- [regra específica do projeto]

## Contexto para próxima sessão
Projeto recém-criado. Stack documentada acima. Próxima tarefa: [descrever aqui].

-------------------------------------------------------------------------------------------------------------------------------------------

LEARNINGS.md — Projeto em Migração

# LEARNINGS.md — [Nome do Projeto]
Gerado em: [data]

## Stack atual (documentada)
- [linguagem] [versão] — [características]
- [framework] [versão] — [padrão de arquitetura]
- [banco de dados] [versão] — [modelo de acesso]
- [outras tecnologias]

## Padrões de arquitetura existentes
[Descrever como o código está organizado HOJE, mesmo que não seja o ideal.]
- [padrão observado] — [como é aplicado hoje]
- [padrão observado] — [como é aplicado hoje]

## Convenções de código existentes
- Nomenclatura: [como é feito hoje]
- Formatação: [como é feito hoje]
- Comentários: [como é feito hoje]

## Integrações externas
- [API/serviço] — [endpoint principal] — [autenticação]
- [API/serviço] — [endpoint principal] — [autenticação]

## Padrões de teste existentes
- Unitários: [framework] — [strategy]
- Integração: [framework] — [strategy]
- E2E: [framework] — [strategy]

## Quality gates (atuais vs desejados)
- Linter: [atual] → [desejado]
- Type checker: [atual] → [desejado]
- Cobertura: [atual]% → [desejado]%

## Débitos técnicos identificados
[Listar os débitos do GAP Analysis que precisam ser corrigidos na migração.]
- [débito]: [impacto] — [prioridade]
- [débito]: [impacto] — [prioridade]

## O que NÃO fazer (durante a migração)
- NÃO reescrever arquitetura inteira de uma vez — fazer progressivo
- NÃO misturar correção de débitos com novas funcionalidades
- NÃO remover código sem antes adicionar testes

## Contexto para próxima sessão
Fase [N] da migração. Próxima tarefa: [ação específica].

--

## Padrões de erro já cometidos

(nenhum registrado ainda)

---

## Padrões de sucesso

(nenhum registrado ainda)

---

## Limitações e decisões de contexto

### [data] — Setup inicial
**Contexto:** Projeto [novo / em migração com risco X]
**Decisões de design:** [ex: "optamos por não usar ORM para ter mais controle nas queries críticas"]
**Premissas assumidas:** [listar o que foi assumido sem validação]

## Débitos registrados (para projetos em migração)

| Débito | Impacto | Fase planejada | Status |
|--------|---------|----------------|--------|
| [ex: sem testes unitários] | [alto/médio/baixo] | Fase 3 | pendente |

-------------------------------------------------------------------------------------------------------------------------------------------

mission-XXX.md — Template

# Missão: [nome descritivo]
Criada em: [data]

## Objetivo
[O que precisa estar funcionando ao final — 1 parágrafo concreto]

## Definition of Done
- [ ] [critério verificável 1]
- [ ] [critério verificável 2]
- [ ] Todos os quality gates passando
- [ ] progress.md atualizado
- [ ] LEARNINGS.md atualizado se identificou padrão novo

## Contexto de negócio
[Por que esta feature existe — sem isso o Generator pode fazer escolhas erradas]

## Fora do escopo (esta missão)
- [listar explicitamente o que NÃO fazer nesta missão]
- [ex: "não refatorar o módulo X mesmo que pareça relacionado"]

-------------------------------------------------------------------------------------------------------------------------------------------

task-XXX.md — Template

# TASK-XXX: [nome atômico]
Parte da missão: missão-XXX

## O que implementar
[Descrição precisa e atômica. Se ambígua, o Generator vai errar.]

## Arquivos envolvidos
- `src/[caminho]` — [o que muda]
- `tests/[caminho]` — [testes a escrever]

## Interface pública esperada
[Tipos, funções, endpoints, schemas ao final desta task]

## Critérios de aceite (Evaluator verifica)
- [ ] [critério específico e testável]
- [ ] Linter passa
- [ ] Testes unitários escritos e passando

## Dependências
- Requer: [TASK-YYY] ou (nenhuma)
- Paralelo a: [TASK-ZZZ] ou (nenhuma)

## Budget estimado
- Arquivos a modificar: N (máx 5)
- Linhas estimadas: ~N (ideal: 200-400)
- Complexidade: baixa / média / alta