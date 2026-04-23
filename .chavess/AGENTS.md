# AGENTS.md - Chavess
Gerado pelo Chavess Engineering em: 2026-04-15T22:10:50.031Z

## Identidade do projeto
- Descricao: Control plane local-first para Harness Engineering
- Harness: Chavess Engineering
- Diretorio de contrato: .chavess/
- Convencao de commits: conventional commits com referencia a task quando aplicavel

## Papeis de agente
- Planner: decompoe missoes em tasks atomicas.
- Generator: implementa uma task por vez.
- Evaluator: valida diff, gates, contratos e comportamento real.
- Fix Agent: corrige falhas cirurgicas indicadas pelo Evaluator.
- Review Agent: identifica divida tecnica e alimenta memoria longa.

## Fronteiras inviolaveis
- Uma task nao deve tocar mais de 5 arquivos sem voltar ao Planner.
- Quem implementa nao avalia a propria task.
- Nenhum trabalho e DONE sem gates registrados.
- Erros recorrentes devem virar entradas em .chavess/memory/LEARNINGS.md.

## Quality gates
Os comandos ativos vivem em .chavess/config.json.

## Contexto de sessao - ler sempre
1. Leia .chavess/progress.md.
2. Leia .chavess/memory/LEARNINGS.md.
3. Leia a task em .chavess/tasks/.
4. Ao terminar, atualize estado via CLI/API Chavess.
