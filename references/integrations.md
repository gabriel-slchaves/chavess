# Integrações Externas — Obsidian e Telegram

Leia este arquivo quando o usuário quiser conectar o Harness com Obsidian ou Telegram.
As integrações são opcionais e modulares — cada uma funciona independentemente.

---

## Obsidian — Memória Persistente Bidirecional

### Papel no Harness

O Obsidian serve como **vault de memória de longo prazo** do sistema.
Enquanto o `LEARNINGS.md` do projeto é memória específica daquele repositório,
o Obsidian guarda padrões que transcendem projetos — aprendizados arquiteturais,
decisões recorrentes, antipadrões pessoais do desenvolvedor.

### Fluxo: escrita (Harness → Obsidian)

Ao final de uma missão concluída ou ao detectar um padrão novo relevante,
o agente escreve uma nota no vault:

```
vault/
└── harness/
    ├── learnings/
    │   ├── 2025-01-15-dependencia-circular-auth.md
    │   └── 2025-01-20-teste-fake-form-submit.md
    ├── missions/
    │   ├── 2025-01-10-auth-module.md   ← resumo pós-missão
    │   └── 2025-01-18-dashboard.md
    └── patterns/
        ├── boas-praticas.md            ← padrões de sucesso acumulados
        └── antipaterns.md              ← padrões de falha acumulados
```

### Script de sync: harness → obsidian

```bash
#!/bin/bash
# .harness/sync-obsidian.sh
# Copia LEARNINGS.md e progress de missão concluída para o vault

VAULT_PATH="$HOME/Documents/Obsidian/vault"  # ajustar para seu vault
PROJECT_NAME=$(basename $(pwd))
DATE=$(date '+%Y-%m-%d')

# Sincronizar LEARNINGS
mkdir -p "$VAULT_PATH/harness/learnings"
cp .harness/LEARNINGS.md "$VAULT_PATH/harness/learnings/$DATE-$PROJECT_NAME.md"

# Criar nota de missão concluída (se missão foi finalizada)
if [ "$1" = "--mission" ] && [ -n "$2" ]; then
  MISSION_FILE=".harness/specs/$2.md"
  if [ -f "$MISSION_FILE" ]; then
    mkdir -p "$VAULT_PATH/harness/missions"
    cp "$MISSION_FILE" "$VAULT_PATH/harness/missions/$DATE-$PROJECT_NAME-$2.md"
  fi
fi

echo "Vault sincronizado em $VAULT_PATH/harness/"
```

### Script de leitura: obsidian → harness (contexto)

Para injetar conhecimento do vault no bootstrap:

```bash
#!/bin/bash
# Adicionar ao init.sh — bloco de contexto do vault

VAULT_PATH="$HOME/Documents/Obsidian/vault"

echo "── VAULT OBSIDIAN (padrões globais) ─"
if [ -f "$VAULT_PATH/harness/patterns/antipatterns.md" ]; then
  echo "Antipadrões conhecidos:"
  cat "$VAULT_PATH/harness/patterns/antipatterns.md" | head -30
fi

if [ -f "$VAULT_PATH/harness/patterns/boas-praticas.md" ]; then
  echo "Boas práticas:"
  cat "$VAULT_PATH/harness/patterns/boas-praticas.md" | head -20
fi
```

### Nota de aprendizado — template Obsidian

```markdown
---
tags: harness, learning, [projeto], [categoria]
date: {{date}}
project: [nome do projeto]
---

# [Título do aprendizado]

## O que aconteceu
[Descrição]

## Categoria
- [ ] Arquitetura
- [ ] Linter / Types
- [ ] Testes
- [ ] Integração
- [ ] E2E
- [ ] Git

## Regra derivada
> [Regra em 1 frase]

## Aplicável a outros projetos?
- [ ] Sim → adicionar em `patterns/`
- [ ] Não — específico deste projeto
```

### Nota de missão concluída — template Obsidian

```markdown
---
tags: harness, mission, [projeto]
date: {{date}}
status: DONE
---

# Missão: [nome] — [projeto]

## Resumo
[O que foi implementado em 2-3 frases]

## Tasks concluídas
- [x] TASK-001: ...
- [x] TASK-002: ...

## Aprendizados desta missão
[Links para notas de learning relevantes]

## Tempo total (estimado)
[N sessões / N horas]

## O que faria diferente
[Reflexão honesta]
```

### Integração com Obsidian Plugin (opcional)

Se usar o plugin **Obsidian Dataview**, você pode criar uma query que agrega
todos os aprendizados do Harness:

```dataview
TABLE date, project, file.link as "Aprendizado"
FROM "harness/learnings"
SORT date DESC
LIMIT 20
```

---

## Telegram — Interface de Comunicação Bidirecional

### Papel no Harness

O Telegram serve como **inbox externo** para o desenvolvedor interagir com
o sistema Harness sem precisar estar no terminal. Funciona em dois sentidos:

- **Notificações** (Harness → Telegram): alertas de progresso, gates falhando, missão concluída
- **Comandos** (Telegram → Harness): checar status, aprovar próxima task, receber briefing

### Setup do bot

```bash
# 1. Criar bot no @BotFather no Telegram
#    Guardar o TELEGRAM_BOT_TOKEN

# 2. Pegar seu chat_id
#    Enviar /start para o bot, depois:
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getUpdates"
#    Pegar o "chat.id" da resposta

# 3. Adicionar ao .env do projeto:
TELEGRAM_BOT_TOKEN=xxx
TELEGRAM_CHAT_ID=yyy
```

### Script de notificação (Harness → Telegram)

```bash
#!/bin/bash
# .harness/notify.sh — Envia mensagem para o Telegram
# Uso: bash .harness/notify.sh "mensagem aqui"

TELEGRAM_BOT_TOKEN="${TELEGRAM_BOT_TOKEN}"
TELEGRAM_CHAT_ID="${TELEGRAM_CHAT_ID}"
PROJECT_NAME=$(basename $(pwd))
MESSAGE="[${PROJECT_NAME}] $1"

curl -s -X POST \
  "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
  -d "chat_id=${TELEGRAM_CHAT_ID}" \
  -d "text=${MESSAGE}" \
  -d "parse_mode=Markdown" \
  > /dev/null

echo "Notificação enviada: $1"
```

### Integrar notificações no fluxo Harness

Adicionar chamadas ao `notify.sh` nos momentos-chave:

```bash
# No final de cada quality gate no Evaluator:
bash .harness/notify.sh "✅ TASK-003: Gates passando — aguardando próxima task"

# No FAIL do Evaluator:
bash .harness/notify.sh "⚠️ TASK-003 FAIL — Gate 2 (cobertura): 67% < 80%\nAguardando Fix Agent"

# Na conclusão de missão:
bash .harness/notify.sh "🎯 MISSÃO CONCLUÍDA: auth-module — 7/7 tasks ✅"

# No estouro de contexto:
bash .harness/notify.sh "🛑 Contexto chegando ao limite em TASK-005\nSalvando estado e encerrando sessão"
```

### Bot bidirecional (recebe comandos)

Para o modo bidirecional, um script Python que roda em background
e responde a comandos via Telegram:

```python
#!/usr/bin/env python3
# .harness/bot.py — Bot Telegram bidirecional para Harness

import os
import subprocess
import requests
import time

TOKEN = os.environ["TELEGRAM_BOT_TOKEN"]
CHAT_ID = os.environ["TELEGRAM_CHAT_ID"]
BASE_URL = f"https://api.telegram.org/bot{TOKEN}"

COMMANDS = {
    "/status": lambda: read_file(".harness/progress.md"),
    "/learnings": lambda: read_file(".harness/LEARNINGS.md"),
    "/gates": lambda: run_command("npm run harness:gates 2>&1 | tail -20"),
    "/git": lambda: run_command("git log --oneline -10"),
    "/help": lambda: (
        "Comandos disponíveis:\n"
        "/status — ver progress.md\n"
        "/learnings — ver LEARNINGS.md\n"
        "/gates — rodar quality gates\n"
        "/git — últimos commits\n"
        "/help — esta mensagem"
    ),
}

def read_file(path: str) -> str:
    try:
        with open(path) as f:
            content = f.read()
        return content[:3000] + "..." if len(content) > 3000 else content
    except FileNotFoundError:
        return f"Arquivo {path} não encontrado."

def run_command(cmd: str) -> str:
    result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    output = result.stdout + result.stderr
    return output[:3000] if output else "Sem output."

def send_message(text: str) -> None:
    requests.post(f"{BASE_URL}/sendMessage", data={
        "chat_id": CHAT_ID,
        "text": text,
        "parse_mode": "Markdown",
    })

def get_updates(offset: int = 0):
    r = requests.get(f"{BASE_URL}/getUpdates", params={"offset": offset, "timeout": 30})
    return r.json().get("result", [])

def main():
    send_message("🤖 Harness Bot online. /help para comandos.")
    offset = 0
    while True:
        updates = get_updates(offset)
        for update in updates:
            offset = update["update_id"] + 1
            msg = update.get("message", {})
            text = msg.get("text", "").strip()
            if str(msg.get("chat", {}).get("id")) != CHAT_ID:
                continue  # ignora mensagens de outros chats
            handler = COMMANDS.get(text)
            if handler:
                send_message(handler())
            else:
                send_message(f"Comando não reconhecido: {text}\n/help para opções.")
        time.sleep(1)

if __name__ == "__main__":
    main()
```

### Iniciar o bot (background)

```bash
# .harness/start-bot.sh
#!/bin/bash
echo "Iniciando Harness Bot..."
nohup python3 .harness/bot.py > .harness/bot.log 2>&1 &
echo $! > .harness/bot.pid
echo "Bot rodando (PID: $(cat .harness/bot.pid))"

# Para parar:
# kill $(cat .harness/bot.pid)
```

Adicionar ao `init.sh` para iniciar automaticamente:

```bash
# No final do init.sh:
if [ -f ".harness/bot.py" ] && [ -n "$TELEGRAM_BOT_TOKEN" ]; then
  if ! kill -0 $(cat .harness/bot.pid 2>/dev/null) 2>/dev/null; then
    bash .harness/start-bot.sh
  else
    echo "Bot já rodando (PID: $(cat .harness/bot.pid))"
  fi
fi
```

---

## Integração completa — Harness + Obsidian + Telegram

Fluxo quando tudo está conectado:

```
Sessão nova
    │
    ├── init.sh roda
    │   ├── Injeta AGENTS.md + progress.md + LEARNINGS.md
    │   ├── Injeta padrões do vault Obsidian
    │   └── Verifica / inicia bot Telegram
    │
    ├── Telegram: "🚀 Sessão iniciada — TASK-005 em andamento"
    │
    ├── [ciclo Generator → Evaluator]
    │   ├── FAIL → Telegram: "⚠️ TASK-005 FAIL — Gate 5 E2E"
    │   └── PASS → Telegram: "✅ TASK-005 concluída"
    │
    ├── Fim de sessão
    │   ├── progress.md atualizado
    │   ├── LEARNINGS.md atualizado
    │   ├── sync-obsidian.sh roda (se padrão novo detectado)
    │   └── Telegram: "🛑 Sessão encerrada — próxima: TASK-006"
    │
    └── Vault Obsidian atualizado com novo aprendizado
```
