# Audit Checklist — Projeto Existente

Use este checklist ao analisar um projeto em andamento antes de aplicar o harness.

---

## 1. Estrutura de código

- [ ] Existe separação clara de camadas? (controllers / services / repositories / etc.)
- [ ] Dependências circulares entre módulos?
- [ ] Código de negócio misturado com infraestrutura (banco, HTTP)?
- [ ] Funções/classes com mais de 200 linhas (indicador de falta de coesão)?
- [ ] Nomenclatura consistente entre arquivos?

## 2. Testes

- [ ] Existem testes? (sim / não / parcial)
- [ ] Tipo de testes: unitários / integração / e2e
- [ ] Os testes rodam em menos de 60 segundos?
- [ ] Testes dependem de banco de dados real ou serviços externos sem mock?
- [ ] Cobertura atual (se disponível): ____%
- [ ] Testes passando? (todos / parcial / desconhecido)

## 3. Tooling de qualidade

- [ ] Linter configurado? Qual: ___________
- [ ] Type checker? Qual: ___________
- [ ] Formatter automático? Qual: ___________
- [ ] Pre-commit hooks?
- [ ] CI/CD rodando em PRs?

## 4. Gestão de dependências

- [ ] Dependências fixadas com lockfile? (package-lock.json, poetry.lock, Cargo.lock, etc.)
- [ ] Dependências desatualizadas com vulnerabilidades conhecidas?
- [ ] Dependências de desenvolvimento separadas das de produção?

## 5. Documentação e convenções

- [ ] README existe e está atualizado?
- [ ] Convenção de commits definida? (conventional commits, etc.)
- [ ] Variáveis de ambiente documentadas? (.env.example)
- [ ] Como rodar localmente está documentado?

## 6. Git e histórico

- [ ] Commits com mensagens descritivas?
- [ ] Branches com nomes semânticos?
- [ ] .gitignore adequado para a stack?

---

## Scoring de Risco de Migração

Conte os itens marcados como ✅ (presentes/saudáveis):

| Score | Risco | Implicação |
|-------|-------|------------|
| 20+ itens OK | BAIXO | Fase 1 em < 2h, tudo corre bem |
| 12-19 itens OK | MÉDIO | Fase 2 necessária antes de novas features |
| < 12 itens OK | ALTO | Migrar em paralelo às features; não parar tudo |

**Regra para risco ALTO:** Não bloqueie o desenvolvimento para "arrumar tudo primeiro".
Adicione o harness, documente os débitos no LEARNINGS.md, e melhore progressivamente.