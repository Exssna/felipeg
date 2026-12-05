# Felipe Remote Control

Sistema de controle remoto completo acessível via web. Controle computadores remotos através do navegador em `http://felipegg.discloud.com`.

## Estrutura do Projeto

```
felipe/
├── server.js              # Backend Node.js (WebSocket + API REST)
├── package.json           # Dependências do servidor
├── discloud.config        # Configuração para deploy na Discloud
├── .env.example           # Variáveis de ambiente exemplo
├── public/
│   ├── index.html         # Frontend - Painel de controle
│   ├── style.css          # Estilos CSS
│   └── app.js             # Lógica frontend (WebSocket, controle, tela)
└── agent/
    ├── agent.py           # Agente cliente (instalar no PC remoto)
    ├── requirements.txt   # Dependências Python do agente
    ├── start_agent.bat    # Script de inicialização Windows
    ├── install_stealth.bat# Instalação invisível (sem janela, sem rastro)
    ├── start_hidden.vbs   # Inicializador oculto (VBS)
    └── README.md          # Instruções do agente
```

## Funcionalidades

### Painel Web (Discloud)
- ✅ Listagem de agentes conectados em tempo real
- ✅ Visualização de tela remota ao vivo
- ✅ Controle de mouse (movimento, clique, duplo clique, scroll)
- ✅ Controle de teclado
- ✅ Qualidade de tela ajustável (baixa/média/alta)
- ✅ Transferência de arquivos (upload para o PC remoto)
- ✅ Desligar PC remoto
- ✅ Reiniciar PC remoto
- ✅ Bloquear tela do PC remoto
- ✅ Abrir Gerenciador de Tarefas

### Agente Cliente (PC remoto) - MODO INVISÍVEL
- ✅ Execução completamente silenciosa (sem janela de console)
- ✅ Sem ícone na bandeja do sistema
- ✅ Sem notificações visuais
- ✅ Sem barra de tarefas / Alt+Tab
- ✅ Reconexão automática se cair
- ✅ Inicialização automática com o Windows
- ✅ Captura de tela em tempo real
- ✅ Execução remota de mouse e teclado
- ✅ Comandos do sistema (desligar, reiniciar, bloquear)
- ✅ Recepção de arquivos

## Deploy na Discloud

### 1. Instalar a CLI da Discloud
```bash
npm install -g discloud
```

### 2. Fazer login
```bash
discloud login
```

### 3. Fazer upload do projeto
Na pasta `D:\felipe\`:
```bash
discloud upload
```

### 4. Iniciar o serviço
```bash
discloud start felipe-remote-control
```

O site estará disponível em: `http://felipegg.discloud.com`

## Uso do Sistema

### Passo 1: Instalar o Agente no PC Remoto (MODO INVISÍVEL)

No PC que será controlado remoto, execute como administrador:

```bash
agent\install_stealth.bat
```

Este script:
1. Instala as dependências Python silenciosamente
2. Executa o agente usando `pythonw.exe` (sem janela de console)
3. Adiciona ao registro do Windows para iniciar com o sistema
4. Cria tarefa no Agendador de Tarefas para persistência

Ou use o VBS para iniciar completamente oculto:
```bash
agent\start_hidden.vbs
```

### Passo 2: Acessar o Painel

Acesse `http://felipegg.discloud.com` no navegador.

### Passo 3: Controlar

1. O agente aparecerá na lista à esquerda (aparece assim que se conectar)
2. Clique no agente para conectar
3. Use o mouse no painel para controlar o PC remoto
4. Use os botões do painel para ações do sistema

## Arquitetura

```
┌─────────────┐      WebSocket      ┌──────────────────┐
│  Navegador  │ ◄─────────────────► │  Servidor Node   │
│  (Discloud) │                     │  (felipegg.dis)  │
└─────────────┘                     └──────────────────┘
                                           │
                                           │ WebSocket
                                           ▼
                                    ┌──────────────┐
                                    │  Agente      │
                                    │  (PC remoto) │
                                    │   Python     │
                                    │   INVISÍVEL  │
                                    └──────────────┘
```

## Segurança

⚠️ **AVISO**: Esta é a versão inicial. Para produção, considere adicionar:
- Autenticação de usuários
- Criptografia TLS/WSS
- Tokens de acesso por agente
- Logs de auditoria
- Limitação de taxa (rate limiting)

## Requisitos

**Servidor (Discloud):** Node.js 16+

**Agente (PC remoto):** Python 3.7+, Windows 10/11
- `pip install websocket-client mss Pillow pynput`
