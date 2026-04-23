# Manual Completo de Instalação do MCP do Chavess

## Visão Geral

O MCP do Chavess é um servidor `stdio` local-first que expõe o control plane de Harness Engineering para agentes compatíveis com MCP, como o Codex.

Hoje o transporte suportado pelo Chavess para MCP é:

- `stdio`
- `Streamable HTTP`

Ou seja: o agente precisa iniciar um processo local que execute:

```bash
pnpm chavess mcp serve
```

O manual abaixo cobre três cenários de instalação:

1. **Local, em uma única máquina**
2. **VPS-only**, com Codex e repositórios no mesmo servidor
3. **Híbrido**, com Codex na VPS e projetos adicionais no desktop Windows via SSH reverso

Tambem cobre a exposicao do MCP por API HTTP para agentes que nao iniciam processos locais.

Repositorio oficial deste workspace:

- HTTPS: `https://github.com/gabriel-slchaves/chavess`
- Git: `git@github.com:gabriel-slchaves/chavess.git`

---

## O Que o MCP do Chavess Expõe

Depois de instalado, o MCP disponibiliza:

- tools estruturadas `project_*`, `mission_*`, `task_*`
- `memory_sync`
- `list_workspace_roots`
- `chavess_cli` com allow-list
- resources de dashboard e arquivos do contrato `.chavess/`

O objetivo é permitir que o agente trabalhe sobre projetos Chavess sem chamar a CLI manualmente para tudo.

---

## Modos de Exposição

O Chavess MCP agora pode rodar de duas formas:

### 1. `stdio`

Uso indicado quando:

- o agente executa processos locais
- o Codex ou cliente MCP esta na mesma maquina

Comando:

```bash
pnpm chavess mcp serve
```

### 2. `Streamable HTTP`

Uso indicado quando:

- o agente se conecta via API
- voce quer expor o MCP para uma VPS, container ou outro cliente remoto

Comando:

```bash
pnpm chavess mcp serve --http --host 127.0.0.1 --port 4310 --path /mcp
```

Com autenticacao:

```bash
pnpm chavess mcp serve --http --host 0.0.0.0 --port 4310 --path /mcp --api-key <token>
```

Ou por variavel de ambiente:

```bash
set CHAVESS_MCP_API_KEY=<token>
pnpm chavess mcp serve --http --host 0.0.0.0 --port 4310 --path /mcp
```

O endpoint de health fica em:

```text
http://<host>:<port>/health
```

## Exemplo rapido de chamada via API

### Inicializacao MCP via HTTP

```bash
curl -X POST "http://127.0.0.1:4310/mcp" ^
  -H "Accept: application/json, text/event-stream" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <token>" ^
  -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2025-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"agent\",\"version\":\"1.0.0\"}}}"
```

### Notificacao de inicializacao concluida

```bash
curl -X POST "http://127.0.0.1:4310/mcp" ^
  -H "Accept: application/json, text/event-stream" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <token>" ^
  -H "Mcp-Session-Id: <session-id>" ^
  -d "{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}"
```

### Listar tools

```bash
curl -X POST "http://127.0.0.1:4310/mcp" ^
  -H "Accept: application/json, text/event-stream" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <token>" ^
  -H "Mcp-Session-Id: <session-id>" ^
  -d "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/list\"}"
```

### Chamar um tool

```bash
curl -X POST "http://127.0.0.1:4310/mcp" ^
  -H "Accept: application/json, text/event-stream" ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <token>" ^
  -H "Mcp-Session-Id: <session-id>" ^
  -d "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"project_init\",\"arguments\":{\"cwd\":\"C:\\\\repo\",\"name\":\"Meu Projeto\"}}}"
```

---

## Pré-requisitos

## Requisitos obrigatórios

- `Node.js 24+`
- `pnpm 10+`
- `Git`
- uma instalação do `Codex` com suporte a MCP

O repositório atual do Chavess exige Node 24+ porque usa `node:sqlite`.

## Requisitos opcionais por cenário

### Para VPS-only

- acesso SSH à VPS
- um usuário persistente para rodar o Codex

### Para cenário híbrido desktop + VPS

- OpenSSH Server habilitado no Windows
- chave SSH dedicada
- túnel reverso persistente

---

## Estrutura Importante no Repositório

Arquivos úteis já existentes no workspace:

- guia de bridge VPS: `C:\Users\Usuário\Desktop\herness\chavess\docs\mcp-vps-bridge.md`
- wrapper Windows CMD: `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.cmd`
- wrapper Windows PowerShell: `C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1`
- bootstrap VPS: `C:\Users\Usuário\Desktop\herness\chavess\scripts\vps\bootstrap-chavess-vps.sh`
- registro MCP na VPS: `C:\Users\Usuário\Desktop\herness\chavess\scripts\vps\register-codex-mcp.sh`
- túnel reverso Windows: `C:\Users\Usuário\Desktop\herness\chavess\scripts\windows\start-chavess-reverse-tunnel.ps1`
- tarefa agendada do túnel: `C:\Users\Usuário\Desktop\herness\chavess\scripts\windows\register-chavess-reverse-tunnel-task.ps1`

---

## Cenário 1 — Instalação Local em Uma Máquina

Esse é o modo mais simples. O Codex e o Chavess ficam na mesma máquina e o MCP é iniciado localmente.

## 1. Clonar o repositório

### Windows

```powershell
cd C:\Users\Usuário\Desktop\herness
git clone https://github.com/gabriel-slchaves/chavess.git chavess
cd chavess
```

### Linux/macOS

```bash
git clone https://github.com/gabriel-slchaves/chavess.git ~/chavess
cd ~/chavess
```

## 2. Instalar dependências

```bash
pnpm install
```

Se o `pnpm` não estiver disponível:

```bash
corepack enable
corepack prepare pnpm@10.33.0 --activate
pnpm install
```

## 3. Validar a instalação básica

```bash
node -v
pnpm -v
pnpm chavess --help
```

Confirme:

- Node em `24.x` ou superior
- `pnpm` funcional
- CLI do Chavess abrindo sem erro

## 4. Testar o MCP manualmente

No diretório do repositório:

```bash
pnpm chavess mcp serve
```

Esse processo deve ficar aberto aguardando comunicação via `stdio`.  
Se subiu sem erro, a instalação do servidor MCP está funcional.

## 5. Registrar no Codex

### Opção A — via `config.toml`

#### Windows

Adicionar ao arquivo:

```text
C:\Users\Usuário\.codex\config.toml
```

Exemplo:

```toml
[mcp_servers.chavess]
command = "powershell"
args = [
  "-NoLogo",
  "-NoProfile",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  "C:\\Users\\Usuário\\Desktop\\herness\\run-chavess-mcp.ps1",
]
```

#### Linux/macOS

Adicionar ao arquivo:

```text
~/.codex/config.toml
```

Exemplo:

```toml
[mcp_servers.chavess]
command = "bash"
args = ["-lc", "cd ~/chavess && pnpm chavess mcp serve"]
```

### Opção B — via `codex mcp add`

#### Windows

```powershell
codex mcp add chavess -- powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1
```

#### Linux/macOS

```bash
codex mcp add chavess -- bash -lc 'cd ~/chavess && pnpm chavess mcp serve'
```

## 6. Reiniciar o Codex

Se o cliente não recarregar MCP dinamicamente, reinicie o processo do Codex.

## 7. Verificação dentro do Codex

Use o MCP recém-registrado e valide:

1. `list_workspace_roots`
2. `project_audit`
3. `mission_list`
4. `task_list`

Se `project_audit` funcionar sobre um `cwd` válido, a instalação está concluída.

---

## Cenário 2 — Instalação VPS-Only

Use este cenário quando o Codex roda na VPS e os repositórios também ficam nela.

## 1. Preparar a VPS

Conectar na VPS:

```bash
ssh <usuario>@<ip-da-vps>
```

Instalar ou validar:

- `git`
- `node`
- `pnpm`

Confirmar versões:

```bash
node -v
pnpm -v
git --version
```

## 2. Clonar o Chavess na VPS

```bash
git clone https://github.com/gabriel-slchaves/chavess.git ~/chavess
cd ~/chavess
pnpm install
```

## 3. Usar o bootstrap opcional do projeto

Se quiser validar a instalação e padronizar update:

```bash
export CHAVESS_REPO_URL=https://github.com/gabriel-slchaves/chavess.git
bash ~/chavess/scripts/vps/bootstrap-chavess-vps.sh
```

Esse script:

- exige Node 24+
- valida `git`, `node` e `pnpm`
- clona ou atualiza `~/chavess`
- roda `pnpm install`

## 4. Testar o MCP na própria VPS

```bash
cd ~/chavess
pnpm chavess mcp serve
```

Se esse comando sobe sem erro, a VPS está pronta para registrar o MCP.

## 5. Registrar no Codex da VPS

### Opção A — manual no `~/.codex/config.toml`

```toml
[mcp_servers.chavess-vps]
command = "bash"
args = ["-lc", "cd ~/chavess && pnpm chavess mcp serve"]
```

### Opção B — via CLI

```bash
codex mcp add chavess-vps -- bash -lc 'cd ~/chavess && pnpm chavess mcp serve'
```

### Opção C — via script do repositório

```bash
bash ~/chavess/scripts/vps/register-codex-mcp.sh
```

Esse script escreve o bloco `chavess-vps` no `~/.codex/config.toml` e não duplica a seção se ela já existir.

## 6. Verificação

No Codex rodando na VPS:

1. chamar `list_workspace_roots`
2. chamar `project_audit` em um repositório da própria VPS
3. confirmar `mission_list` e `task_list`

---

## Cenário 3 — Instalação Híbrida: Codex na VPS + Projetos no Desktop Windows

Use este cenário quando:

- o Codex roda na VPS
- alguns projetos ficam na VPS
- outros projetos vivem no seu PC Windows

Nesse caso você terá dois MCPs:

- `chavess-vps`
- `chavess-desktop`

## Arquitetura

### `chavess-vps`

- executa na VPS
- acessa filesystem da VPS
- gerencia projetos hospedados na VPS

### `chavess-desktop`

- executa no desktop Windows
- é acessado da VPS por SSH reverso
- gerencia projetos do desktop

## 1. Preparar o desktop Windows

### 1.1. Habilitar o OpenSSH Server

No Windows, habilite o serviço `OpenSSH Server` e confirme que ele aceita autenticação por chave.

### 1.2. Validar o wrapper local do MCP

O wrapper PowerShell já existe:

```text
C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1
```

Conteúdo esperado:

```powershell
Set-Location -LiteralPath (Join-Path $env:USERPROFILE "Desktop\herness\chavess")
pnpm chavess mcp serve
```

Teste local:

```powershell
powershell -NoLogo -NoProfile -ExecutionPolicy Bypass -File C:\Users\Usuário\Desktop\herness\run-chavess-mcp.ps1
```

### 1.3. Subir o túnel reverso

No desktop:

```powershell
cd C:\Users\Usuário\Desktop\herness\chavess
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\start-chavess-reverse-tunnel.ps1 `
  -VpsUser <usuario-da-vps> `
  -VpsHost <ip-da-vps> `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519" `
  -KeepAlive
```

Esse script usa:

- `ServerAliveInterval=30`
- `ServerAliveCountMax=3`
- `BatchMode=yes`
- `StrictHostKeyChecking=yes`
- bind remoto em `127.0.0.1:2222`

## 2. Tornar o túnel persistente

Registrar tarefa agendada:

```powershell
cd C:\Users\Usuário\Desktop\herness\chavess
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\register-chavess-reverse-tunnel-task.ps1 `
  -VpsUser <usuario-da-vps> `
  -VpsHost <ip-da-vps> `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519"
```

## 3. Preparar a VPS

Clone e instale o Chavess:

```bash
git clone https://github.com/gabriel-slchaves/chavess.git ~/chavess
cd ~/chavess
pnpm install
```

Opcionalmente rode o bootstrap:

```bash
export CHAVESS_REPO_URL=https://github.com/gabriel-slchaves/chavess.git
bash ~/chavess/scripts/vps/bootstrap-chavess-vps.sh
```

## 4. Confirmar o acesso reverso ao desktop

Na VPS:

```bash
ssh -p 2222 <usuario-windows>@127.0.0.1 hostname
```

Esse teste precisa funcionar antes do registro do MCP `chavess-desktop`.

## 5. Registrar os MCPs na VPS

### Registro automático

```bash
export CHAVESS_DESKTOP_SSH_USER=<usuario-windows>
bash ~/chavess/scripts/vps/register-codex-mcp.sh
```

Esse script cria:

- `chavess-vps`
- `chavess-desktop`

Configuração gerada para `chavess-desktop`:

```toml
[mcp_servers.chavess-desktop]
command = "ssh"
args = [
  "-T",
  "-p",
  "2222",
  "-o",
  "BatchMode=yes",
  "-o",
  "StrictHostKeyChecking=yes",
  "<usuario-windows>@127.0.0.1",
  "powershell",
  "-NoLogo",
  "-NoProfile",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  "C:\\Users\\Usuário\\Desktop\\herness\\run-chavess-mcp.ps1",
]
```

### Registro manual

Se preferir editar direto:

```toml
[mcp_servers.chavess-vps]
command = "bash"
args = ["-lc", "cd ~/chavess && pnpm chavess mcp serve"]

[mcp_servers.chavess-desktop]
command = "ssh"
args = [
  "-T",
  "-p",
  "2222",
  "-o",
  "BatchMode=yes",
  "-o",
  "StrictHostKeyChecking=yes",
  "<usuario-windows>@127.0.0.1",
  "powershell",
  "-NoLogo",
  "-NoProfile",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  "C:\\Users\\Usuário\\Desktop\\herness\\run-chavess-mcp.ps1",
]
```

## 6. Reiniciar o Codex na VPS

Se o cliente não recarregar MCP automaticamente, reinicie o processo.

## 7. Verificação funcional

### Para `chavess-vps`

1. `project_audit` em um projeto da VPS
2. `mission_list`
3. `task_list`

### Para `chavess-desktop`

1. `project_audit` com `cwd` de um projeto no desktop
2. `mission_list`
3. `task_list`

Critério de aceite:

- o Codex enxerga dois MCPs
- um opera no filesystem da VPS
- outro opera no filesystem do desktop
- não há compartilhamento de SQLite entre hosts

---

## Verificação Rápida Pós-Instalação

Checklist mínima:

```bash
node -v
pnpm -v
cd <repo-do-chavess>
pnpm chavess mcp serve
```

No Codex:

1. `list_workspace_roots`
2. `project_audit`
3. `mission_list`
4. `task_list`

Em cenário híbrido:

```bash
ssh -p 2222 <usuario-windows>@127.0.0.1 hostname
```

---

## Troubleshooting

## Problema: Node abaixo da versão suportada

Sintoma:

- erro ao instalar dependências
- erro em `node:sqlite`

Correção:

- atualizar para Node 24+

## Problema: `pnpm` não encontrado

Correção:

```bash
corepack enable
corepack prepare pnpm@10.33.0 --activate
```

## Problema: o MCP não aparece no Codex

Verificar:

- se o bloco foi salvo em `~/.codex/config.toml` ou `C:\Users\Usuário\.codex\config.toml`
- se o nome da seção está correto
- se o processo do Codex foi reiniciado

## Problema: o processo remoto trava pedindo confirmação de host key

Sintoma:

- o `ssh` abre prompt interativo

Correção:

- conectar manualmente uma vez para gravar `known_hosts`
- manter `StrictHostKeyChecking=yes` apenas depois de fixar as host keys

## Problema: o túnel reverso não sobe

Verificar:

- credenciais SSH
- chave privada correta
- se a VPS aceita reverse tunnel
- se o bind remoto está em `127.0.0.1:2222`

## Problema: o Windows não executa o wrapper PowerShell

Verificar:

- caminho do arquivo
- `ExecutionPolicy`
- se o usuário SSH do Windows enxerga `pnpm`

Se necessário, usar o wrapper `.cmd` no lugar do `.ps1`.

## Problema: o `project_audit` falha no cenário híbrido

Verificar:

- se o `cwd` informado existe no host correto
- se o agente está chamando o MCP correto
- se o repositório está acessível pelo usuário remoto

---

## Segurança Recomendada

- usar chave SSH dedicada para o túnel e para o acesso remoto
- desabilitar login por senha no OpenSSH do Windows
- manter `StrictHostKeyChecking=yes`
- fixar host keys antes de automatizar
- não expor a porta do túnel em `0.0.0.0`
- não compartilhar SQLite entre desktop e VPS
- usar usuários dedicados para automação quando possível

---

## Operação e Manutenção

## Atualizar o Chavess

### Desktop/local

```bash
cd <repo-do-chavess>
git pull --ff-only
pnpm install
```

### VPS

```bash
export CHAVESS_REPO_URL=https://github.com/gabriel-slchaves/chavess.git
bash ~/chavess/scripts/vps/bootstrap-chavess-vps.sh
```

## Revalidar o MCP após update

```bash
cd <repo-do-chavess>
pnpm chavess mcp serve
```

Depois, reinicie o Codex se necessário.

---

## Remoção / Rollback

## Remover o MCP do Codex

Editar o `config.toml` e remover os blocos:

- `chavess`
- `chavess-vps`
- `chavess-desktop`

Se o registro foi feito por CLI, remover com o comando equivalente do cliente ou editar o arquivo manualmente.

## Remover o túnel reverso persistente no Windows

```powershell
Unregister-ScheduledTask -TaskName "ChavessReverseTunnel" -Confirm:$false
```

## Parar o túnel manual

- encerrar o processo `ssh.exe`
- ou fechar a sessão PowerShell que mantém o script em execução

## Remover o repositório

Apagar o checkout do Chavess apenas depois de remover a referência no Codex.

---

## Resumo de Comandos Úteis

### Subir o MCP manualmente

```bash
pnpm chavess mcp serve
```

### Bootstrap da VPS

```bash
export CHAVESS_REPO_URL=https://github.com/gabriel-slchaves/chavess.git
bash ~/chavess/scripts/vps/bootstrap-chavess-vps.sh
```

### Registrar MCP na VPS

```bash
export CHAVESS_DESKTOP_SSH_USER=<usuario-windows>
bash ~/chavess/scripts/vps/register-codex-mcp.sh
```

### Subir túnel reverso no desktop

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\start-chavess-reverse-tunnel.ps1 `
  -VpsUser <usuario-da-vps> `
  -VpsHost <ip-da-vps> `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519" `
  -KeepAlive
```

### Registrar túnel persistente

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\windows\register-chavess-reverse-tunnel-task.ps1 `
  -VpsUser <usuario-da-vps> `
  -VpsHost <ip-da-vps> `
  -IdentityFile "$env:USERPROFILE\.ssh\id_ed25519"
```
