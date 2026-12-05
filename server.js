const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = process.env.PORT || 3000;

// Armazenamento em memória
const agents = new Map();
const fileTransfers = new Map();

// HTML embutido - não depende de arquivos externos
const HTML_PAGE = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Felipe Remote Control</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    :root {
      --primary: #6366f1; --primary-hover: #4f46e5; --danger: #ef4444;
      --warning: #f59e0b; --info: #06b6d4; --success: #10b981;
      --bg: #0f172a; --bg-sidebar: #1e293b; --text-primary: #0f172a;
      --text-secondary: #64748b; --text-muted: #94a3b8; --border: #e2e8f0;
      --radius: 12px; --shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
    }
    body { font-family: 'Inter', sans-serif; background: var(--bg);
           color: var(--text-primary); height: 100vh; overflow: hidden; }
    .app { display: flex; height: 100vh; }
    .sidebar { width: 280px; background: var(--bg-sidebar); color: #fff;
               display: flex; flex-direction: column;
               border-right: 1px solid rgba(255,255,255,0.05); flex-shrink: 0; }
    .brand { padding: 24px 20px; border-bottom: 1px solid rgba(255,255,255,0.05);
             background: rgba(15, 23, 42, 0.3); }
    .logo { font-size: 32px; margin-bottom: 8px; }
    .brand-name { font-size: 18px; font-weight: 700; }
    .brand-sub { font-size: 11px; color: var(--text-muted);
                 text-transform: uppercase; margin-top: 2px; }
    .section { padding: 20px; flex: 1; overflow-y: auto; }
    .section-title { font-size: 11px; font-weight: 600; color: var(--text-muted);
                     text-transform: uppercase; margin-bottom: 16px;
                     display: flex; align-items: center; gap: 8px; }
    .agent-list { display: flex; flex-direction: column; gap: 8px; }
    .empty-state { display: flex; flex-direction: column; align-items: center;
                   justify-content: center; padding: 40px 20px;
                   color: var(--text-muted); text-align: center; }
    .empty-icon { font-size: 48px; margin-bottom: 12px; opacity: 0.5; }
    .empty-text { font-size: 14px; font-weight: 500; margin-bottom: 4px; }
    .agent-item { display: flex; align-items: center; gap: 12px;
                  padding: 14px 16px; background: rgba(255,255,255,0.03);
                  border: 1px solid rgba(255,255,255,0.05);
                  border-radius: var(--radius); cursor: pointer;
                  transition: all 0.2s; position: relative; overflow: hidden; }
    .agent-item:hover { background: rgba(255,255,255,0.06);
                        border-color: rgba(99,102,241,0.3); transform: translateY(-1px); }
    .agent-item.selected { background: rgba(99,102,241,0.1);
                           border-color: var(--primary); }
    .agent-avatar { width: 40px; height: 40px; border-radius: var(--radius);
                    background: linear-gradient(135deg, var(--primary), #ec4899);
                    display: flex; align-items: center; justify-content: center;
                    font-size: 18px; flex-shrink: 0; }
    .agent-dot { position: absolute; top: 10px; left: 10px; width: 8px; height: 8px;
                 border-radius: 50%; background: var(--success);
                 border: 2px solid var(--bg-sidebar); }
    .agent-dot.offline { background: var(--text-muted); }
    .agent-info { flex: 1; min-width: 0; }
    .agent-name { font-size: 14px; font-weight: 600; color: #fff;
                  margin-bottom: 2px; white-space: nowrap; overflow: hidden;
                  text-overflow: ellipsis; }
    .agent-meta { font-size: 11px; color: var(--text-muted);
                  display: flex; flex-direction: column; gap: 2px; }
    .agent-actions { display: flex; gap: 4px; opacity: 0; transition: 0.2s; }
    .agent-item:hover .agent-actions { opacity: 1; }
    .agent-action-btn { width: 28px; height: 28px; border-radius: 6px;
                        border: none; background: rgba(255,255,255,0.1);
                        color: #fff; cursor: pointer; font-size: 12px; }
    .quick-actions { display: flex; flex-direction: column; gap: 8px; }
    .status-bar { padding: 16px 20px; border-top: 1px solid rgba(255,255,255,0.05);
                  background: rgba(0,0,0,0.2); }
    .status-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
    .status-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); }
    .status-dot.connected { background: var(--success); box-shadow: 0 0 8px var(--success); }
    .main-content { flex: 1; display: flex; flex-direction: column;
                    overflow: hidden; background: #f8fafc; }
    .main-header { padding: 20px 24px; background: #fff; border-bottom: 1px solid var(--border);
                   display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
    .header-left h1 { font-size: 20px; font-weight: 700; margin-bottom: 4px; }
    .header-sub { font-size: 13px; color: var(--text-secondary); }
    .header-right { display: flex; align-items: center; gap: 12px; }
    .user-badge { display: flex; align-items: center; gap: 8px;
                  padding: 8px 12px; background: #f8fafc;
                  border-radius: var(--radius-sm); border: 1px solid var(--border); }
    .desktop-container { flex: 1; display: flex; flex-direction: column;
                         overflow: hidden; }
    .desktop-toolbar { padding: 12px 24px; background: #fff; border-bottom: 1px solid var(--border);
                       display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
    .toolbar-left { display: flex; align-items: center; gap: 10px; }
    .agent-badge { display: flex; align-items: center; gap: 8px;
                   font-size: 13px; font-weight: 500; color: var(--text-primary); }
    .toolbar-center { display: flex; gap: 8px; }
    .fps-indicator { font-size: 11px; font-family: monospace; color: var(--text-secondary);
                     background: #f8fafc; padding: 4px 8px; border-radius: 4px;
                     border: 1px solid var(--border); }
    .desktop-viewport { flex: 1; position: relative; background: #000;
                        overflow: auto; display: flex; align-items: center;
                        justify-content: center; }
    .screen-wrapper { position: relative; max-width: 100%; max-height: 100%;
                      display: flex; align-items: center; justify-content: center;
                      cursor: crosshair; }
    .remote-screen { max-width: 100%; max-height: 100%; object-fit: contain;
                     background: #000; }
    .screen-loading { position: absolute; top: 50%; left: 50%;
                      transform: translate(-50%, -50%); display: flex;
                      flex-direction: column; align-items: center; gap: 12px;
                      color: #fff; z-index: 10; }
    .spinner { width: 40px; height: 40px; border: 3px solid rgba(255,255,255,0.2);
               border-top: 3px solid var(--primary); border-radius: 50%;
               animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text { font-size: 14px; font-weight: 500; }
    .control-panel { padding: 16px 24px; background: #fff; border-top: 1px solid var(--border);
                     display: flex; flex-direction: column; gap: 16px; flex-shrink: 0; }
    .control-group { display: flex; flex-direction: column; gap: 10px; }
    .control-label { font-size: 11px; font-weight: 600; color: var(--text-secondary);
                     text-transform: uppercase; letter-spacing: 0.08em; }
    .system-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .file-transfer { display: flex; flex-direction: column; gap: 10px; }
    .file-transfer input[type="file"] { display: none; }
    .file-status { font-size: 12px; color: var(--text-secondary); min-height: 16px; }
    .btn { display: inline-flex; align-items: center; justify-content: center;
           gap: 6px; padding: 8px 16px; font-size: 13px; font-weight: 500;
           border: none; border-radius: var(--radius-sm); cursor: pointer;
           transition: 0.2s; white-space: nowrap; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-primary { background: var(--primary); color: #fff; }
    .btn-primary:hover:not(:disabled) { background: var(--primary-hover); transform: translateY(-1px); }
    .btn-danger { background: var(--danger); color: #fff; }
    .btn-danger:hover:not(:disabled) { background: #dc2626; transform: translateY(-1px); }
    .btn-warning { background: var(--warning); color: #fff; }
    .btn-warning:hover:not(:disabled) { background: #d97706; transform: translateY(-1px); }
    .btn-info { background: var(--info); color: #fff; }
    .btn-info:hover:not(:disabled) { background: #0891b2; transform: translateY(-1px); }
    .btn-outline { background: #fff; color: var(--text-primary);
                   border: 1px solid var(--border); }
    .btn-outline:hover:not(:disabled) { background: #f8fafc; border-color: var(--primary); color: var(--primary); }
    .btn-sm { padding: 6px 12px; font-size: 12px; }
    .btn-full { width: 100%; }
    .empty-state-main { flex: 1; display: flex; align-items: center;
                        justify-content: center; padding: 40px; }
    .empty-card { background: #fff; border-radius: var(--radius);
                  padding: 48px; max-width: 500px; text-align: center;
                  box-shadow: var(--shadow-lg); border: 1px solid var(--border); }
    .empty-icon { font-size: 64px; margin-bottom: 24px; display: block; }
    .empty-card h2 { font-size: 24px; font-weight: 700; margin-bottom: 12px; }
    .empty-card p { font-size: 15px; color: var(--text-secondary);
                    margin-bottom: 32px; line-height: 1.6; }
    .features-list { display: flex; flex-direction: column; gap: 12px; text-align: left; }
    .feature { display: flex; align-items: center; gap: 12px;
               font-size: 14px; color: var(--text-secondary); }
    .feature-icon { font-size: 20px; width: 24px; text-align: center; }
    #notifications { position: fixed; top: 20px; right: 20px; z-index: 1000;
                     display: flex; flex-direction: column; gap: 8px; pointer-events: none; }
    .notification { pointer-events: auto; background: #fff;
                    border-radius: var(--radius-sm); padding: 12px 16px;
                    box-shadow: var(--shadow-lg); border: 1px solid var(--border);
                    display: flex; align-items: center; gap: 10px;
                    min-width: 280px; animation: slideIn 0.3s ease; }
    @keyframes slideIn { from { transform: translateX(100%); opacity: 0; }
                         to { transform: translateX(0); opacity: 1; } }
    .notification-content { font-size: 13px; font-weight: 500; color: var(--text-primary); }
    .notification-close { background: none; border: none; color: var(--text-muted);
                          cursor: pointer; font-size: 16px; margin-left: auto; }
    @media (max-width: 768px) { .sidebar { width: 240px; } }
  </style>
</head>
<body>
  <div class="app">
    <aside class="sidebar">
      <div class="brand">
        <div class="logo">🖥️</div>
        <div class="brand-name">Felipe Remote</div>
        <div class="brand-sub">Controle Remoto</div>
      </div>
      <div class="section">
        <div class="section-title">Agentes Conectados</div>
        <div class="agent-list" id="agentList">
          <div class="empty-state">
            <div class="empty-icon">🔍</div>
            <div class="empty-text">Nenhum agente conectado</div>
            <div class="empty-sub">Instale o agente no PC remoto</div>
          </div>
        </div>
      </div>
      <div class="section">
        <div class="section-title">Ações Rápidas</div>
        <div class="quick-actions">
          <button class="btn btn-outline btn-full" onclick="app.refreshAgents()">
            <span>🔄</span> Atualizar Lista
          </button>
          <button class="btn btn-outline btn-full" onclick="app.showInfo()">
            <span>🔗</span> Info de Conexão
          </button>
        </div>
      </div>
      <div class="status-bar">
        <div class="status-item">
          <span class="status-dot" id="wsStatusDot"></span>
          <span id="wsStatusText">Desconectado</span>
        </div>
      </div>
    </aside>
    <main class="main-content">
      <header class="main-header">
        <div class="header-left">
          <h1 id="pageTitle">Selecione um agente</h1>
          <span class="header-sub" id="headerSub">Escolha um PC na lista para começar</span>
        </div>
        <div class="header-right">
          <div class="user-badge">
            <span class="user-icon">👤</span>
            <span class="user-text">Admin</span>
          </div>
          <button class="btn btn-danger" onclick="app.disconnectAgent()">
            <span>⏹️</span> Desconectar
          </button>
        </div>
      </header>
      <section class="desktop-container" id="desktopContainer" style="display: none;">
        <div class="desktop-toolbar">
          <div class="toolbar-left">
            <span class="agent-badge">
              <span class="dot"></span>
              <span id="agentNameDisplay">Agente</span>
            </span>
          </div>
          <div class="toolbar-center">
            <button class="btn btn-outline btn-sm" onclick="app.setQuality('low')">📉 Baixa</button>
            <button class="btn btn-outline btn-sm active" onclick="app.setQuality('medium')" id="btnQualityMed">📊 Média</button>
            <button class="btn btn-outline btn-sm" onclick="app.setQuality('high')">📈 Alta</button>
          </div>
          <div class="toolbar-right">
            <div class="fps-indicator" id="fpsIndicator">0 FPS</div>
          </div>
        </div>
        <div class="desktop-viewport">
          <div class="screen-wrapper" id="screenWrapper">
            <div class="screen-loading" id="screenLoading">
              <div class="spinner"></div>
              <div class="loading-text">Conectando à tela remota...</div>
            </div>
            <canvas id="remoteScreen" class="remote-screen"></canvas>
            <div class="screen-overlay" id="screenOverlay"></div>
          </div>
        </div>
        <div class="control-panel">
          <div class="control-group">
            <div class="control-label">Controle do Mouse</div>
            <div class="control-hints">
              <span class="hint">🖱️ Clique para clicar</span>
              <span class="hint">🔄 Arrastar para mover</span>
              <span class="hint">📋 Ctrl+V para colar</span>
            </div>
          </div>
          <div class="control-group">
            <div class="control-label">Ações do Sistema</div>
            <div class="system-actions">
              <button class="btn btn-danger btn-sm" onclick="app.sysCmd('shutdown')" title="Desligar">⏻ Desligar</button>
              <button class="btn btn-warning btn-sm" onclick="app.sysCmd('restart')" title="Reiniciar">🔄 Reiniciar</button>
              <button class="btn btn-info btn-sm" onclick="app.sysCmd('lock')" title="Bloquear">🔒 Bloquear</button>
              <button class="btn btn-info btn-sm" onclick="app.sysCmd('taskmgr')" title="Gerenciador">⚙️ Gerenciador</button>
            </div>
          </div>
          <div class="control-group">
            <div class="control-label">Transferência de Arquivos</div>
            <div class="file-transfer">
              <input type="file" id="fileInput" multiple onchange="app.uploadFile()">
              <button class="btn btn-primary btn-sm" onclick="document.getElementById('fileInput').click()">
                <span>📁</span> Selecionar Arquivo
              </button>
              <div class="file-status" id="fileStatus"></div>
            </div>
          </div>
        </div>
      </section>
      <section class="empty-state-main" id="emptyStateMain">
        <div class="empty-card">
          <div class="empty-icon">🖥️</div>
          <h2>Controle Remoto</h2>
          <p>Selecione um agente na lista à esquerda para começar a controlar o PC remoto.</p>
          <div class="features-list">
            <div class="feature"><span class="feature-icon">📺</span><span>Ver tela em tempo real</span></div>
            <div class="feature"><span class="feature-icon">🖱️</span><span>Controlar mouse e teclado</span></div>
            <div class="feature"><span class="feature-icon">📁</span><span>Enviar e receber arquivos</span></div>
            <div class="feature"><span class="feature-icon">⏻</span><span>Desligar e reiniciar PC</span></div>
          </div>
        </div>
      </section>
    </main>
  </div>
  <div id="notifications"></div>
  <script>
    class FelipeRemote {
      constructor() {
        this.ws = null;
        this.wsUrl = window.location.origin.replace('http', 'ws');
        this.selectedAgentId = null;
        this.screenCanvas = document.getElementById('remoteScreen');
        this.screenCtx = this.screenCanvas.getContext('2d');
        this.screenOverlay = document.getElementById('screenOverlay');
        this.screenWrapper = document.getElementById('screenWrapper');
        this.quality = 'medium';
        this.scaleX = 1; this.scaleY = 1;
        this.notifications = document.getElementById('notifications');
        this.init();
      }
      init() { this.connectWS(); this.setupScreenEvents(); this.setupKeyboard(); this.loop(); }
      connectWS() {
        try {
          this.ws = new WebSocket(this.wsUrl);
          this.ws.onopen = () => {
            this.notify('Conectado ao servidor', 'success');
            document.getElementById('wsStatusDot').className = 'status-dot connected';
            document.getElementById('wsStatusText').textContent = 'Conectado';
            this.loadAgents();
          };
          this.ws.onmessage = (e) => { this.handleMessage(JSON.parse(e.data)); };
          this.ws.onclose = () => {
            this.notify('Desconectado', 'error');
            document.getElementById('wsStatusDot').className = 'status-dot';
            document.getElementById('wsStatusText').textContent = 'Desconectado';
            setTimeout(() => this.connectWS(), 3000);
          };
        } catch { setTimeout(() => this.connectWS(), 3000); }
      }
      loadAgents() {
        fetch(window.location.origin + '/api/agents')
          .then(r => r.json()).then(a => this.renderList(a))
          .catch(() => this.notify('Erro ao carregar agentes', 'error'));
      }
      handleMessage(msg) {
        if (msg.type === 'agents-list') this.renderList(msg.agents);
        else if (msg.type === 'screen-data') this.renderScreen(msg.data);
        else if (msg.type === 'error') this.notify(msg.error, 'error');
        else if (msg.type === 'file-ack') this.notify('Arquivo entregue', 'success');
      }
      renderList(agents) {
        const list = document.getElementById('agentList');
        const empty = document.querySelector('.empty-state');
        if (!agents || agents.length === 0) {
          if (empty) empty.style.display = 'flex';
          list.innerHTML = ''; return;
        }
        if (empty) empty.style.display = 'none';
        list.innerHTML = agents.map(a => `
          <div class="agent-item ${this.selectedAgentId===a.id?'selected':''}"
               onclick="app.selectAgent('${a.id}', this)">
            <div class="agent-avatar">💻</div>
            <div class="agent-dot ${a.online?'':'offline'}"></div>
            <div class="agent-info">
              <div class="agent-name">${a.name}</div>
              <div class="agent-meta">
                <span>🖥️ ${a.platform}</span><span>👤 ${a.user}</span><span>📍 ${a.ip}</span>
              </div>
            </div>
            <div class="agent-actions">
              <button class="agent-action-btn" title="Desconectar"
                      onclick="event.stopPropagation(); app.disconnectAgent('${a.id}')">⏹️</button>
            </div>
          </div>
        `).join('');
      }
      selectAgent(id, el) {
        this.selectedAgentId = id;
        document.querySelectorAll('.agent-item').forEach(i => i.classList.remove('selected'));
        if (el) el.classList.add('selected');
        document.getElementById('desktopContainer').style.display = 'block';
        document.getElementById('emptyStateMain').style.display = 'none';
        document.getElementById('pageTitle').textContent = 'Controlando: ' + id.substring(0,8);
        document.getElementById('headerSub').textContent = 'Controle remoto ativo';
        document.getElementById('agentNameDisplay').textContent = id.substring(0,8);
        this.sendToAgent(id, { type: 'command', action: 'start-screen', data: { quality: this.quality } });
        this.notify('Conectado ao agente ' + id.substring(0,8), 'success');
      }
      disconnectAgent(id = null) {
        const tid = id || this.selectedAgentId;
        if (tid) this.sendToAgent(tid, { type: 'command', action: 'stop-screen' });
        this.selectedAgentId = null;
        document.getElementById('desktopContainer').style.display = 'none';
        document.getElementById('emptyStateMain').style.display = 'flex';
        document.getElementById('pageTitle').textContent = 'Selecione um agente';
        document.getElementById('headerSub').textContent = 'Escolha um PC na lista para começar';
        this.screenCtx.clearRect(0, 0, this.screenCanvas.width, this.screenCanvas.height);
        document.querySelectorAll('.agent-item').forEach(i => i.classList.remove('selected'));
      }
      sendToAgent(id, data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ ...data, targetAgentId: id, cmdId: Date.now()+''+Math.random() }));
        } else { this.notify('WebSocket não conectado', 'error'); }
      }
      renderScreen(b64) {
        const img = new Image();
        img.onload = () => {
          this.screenCanvas.width = img.width; this.screenCanvas.height = img.height;
          const r = this.screenWrapper.getBoundingClientRect();
          this.scaleX = img.width / r.width; this.scaleY = img.height / r.height;
          this.screenCtx.drawImage(img, 0, 0);
          const now = performance.now();
          if (this.lastFrameTime) this.fps = Math.round(1000/(now-this.lastFrameTime));
          this.lastFrameTime = now;
          document.getElementById('fpsIndicator').textContent = (this.fps||0)+' FPS';
          document.getElementById('screenLoading').style.display = 'none';
        };
        img.src = b64;
      }
      setQuality(q) { this.quality = q;
        document.querySelectorAll('.toolbar-center .btn').forEach(b => { b.classList.remove('active','btn-primary'); b.classList.add('btn-outline'); });
        event.target.classList.add('active','btn-primary'); event.target.classList.remove('btn-outline');
        if (this.selectedAgentId) this.sendToAgent(this.selectedAgentId, { type:'command', action:'set-quality', data:{quality:q} });
      }
      setupScreenEvents() {
        const ov = this.screenOverlay;
        const mv = (e) => { if(!this.selectedAgentId) return;
          const r = this.screenCanvas.getBoundingClientRect();
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'mouse-move',
            data: { x: (e.clientX-r.left)*this.scaleX, y: (e.clientY-r.top)*this.scaleY } }); };
        ov.addEventListener('mousemove', mv);
        ov.addEventListener('mousedown', (e) => { if(!this.selectedAgentId) return;
          ov.classList.add('active'); const r = this.screenCanvas.getBoundingClientRect();
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'mouse-down',
            data: { x: (e.clientX-r.left)*this.scaleX, y: (e.clientY-r.top)*this.scaleY, button: e.button } }); });
        ov.addEventListener('mouseup', (e) => { if(!this.selectedAgentId) return;
          ov.classList.remove('active'); const r = this.screenCanvas.getBoundingClientRect();
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'mouse-up',
            data: { x: (e.clientX-r.left)*this.scaleX, y: (e.clientY-r.top)*this.scaleY, button: e.button } }); });
        ov.addEventListener('dblclick', (e) => { if(!this.selectedAgentId) return;
          const r = this.screenCanvas.getBoundingClientRect();
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'double-click',
            data: { x: (e.clientX-r.left)*this.scaleX, y: (e.clientY-r.top)*this.scaleY } }); });
        ov.addEventListener('wheel', (e) => { if(!this.selectedAgentId) return;
          e.preventDefault(); const r = this.screenCanvas.getBoundingClientRect();
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'scroll',
            data: { x: (e.clientX-r.left)*this.scaleX, y: (e.clientY-r.top)*this.scaleY, deltaY: e.deltaY } }); }, {passive:false});
      }
      setupKeyboard() {
        document.addEventListener('keydown', (e) => { if(!this.selectedAgentId) return;
          if(e.ctrlKey||e.metaKey||e.altKey) return;
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'key-down', data:{key:e.key, code:e.code} }); });
        document.addEventListener('keyup', (e) => { if(!this.selectedAgentId) return;
          if(e.ctrlKey||e.metaKey||e.altKey) return;
          this.sendToAgent(this.selectedAgentId, { type:'input-event', action:'key-up', data:{key:e.key, code:e.code} }); });
      }
      sysCmd(action) {
        if(!this.selectedAgentId) { this.notify('Selecione um agente primeiro', 'warn'); return; }
        if(!confirm('Tem certeza que deseja '+action+' este PC?')) return;
        this.sendToAgent(this.selectedAgentId, { type:'command', action:action, data:{} });
        this.notify('Comando '+action+' enviado', 'info');
      }
      uploadFile() {
        if(!this.selectedAgentId) { this.notify('Selecione um agente primeiro', 'warn'); return; }
        const f = document.getElementById('fileInput').files;
        if(!f||f.length===0) return;
        const fd = new FormData(); for(let i=0;i<f.length;i++) fd.append('file',f[i]);
        fetch(window.location.origin+'/api/agents/'+this.selectedAgentId+'/file', {method:'POST', body:fd})
          .then(r=>r.json()).then(r=>{ if(r.ok) this.notify(f.length+' arquivo(s) enviado(s)','success');
            else this.notify('Erro ao enviar','error'); }).catch(()=>this.notify('Erro ao enviar','error'));
      }
      loop() { requestAnimationFrame(()=>this.loop()); }
      notify(msg, type='info') {
        const n = document.createElement('div');
        n.className = 'notification '+type;
        n.innerHTML = '<div class="notification-content">'+msg+'</div><button class="notification-close" onclick="this.parentElement.remove()">×</button>';
        this.notifications.appendChild(n); setTimeout(()=>n.remove(), 4000);
      }
      refreshAgents() { this.loadAgents(); this.notify('Atualizando...','info'); }
      showInfo() { alert('Servidor: '+this.wsUrl+'\\nAgentes: '+document.querySelectorAll('.agent-item').length); }
    }
    const app = new FelipeRemote();
  </script>
</body>
</html>`;

// ==========================================
// ROTAS
// ==========================================
app.get('/', (req, res) => res.send(HTML_PAGE));

app.get('/api/agents', (req, res) => {
  const list = [];
  for (const [id, a] of agents) {
    list.push({
      id, name: a.info?.hostname || 'Desconhecido',
      ip: a.info?.ip || 'N/A', platform: a.info?.platform || 'N/A',
      user: a.info?.user || 'N/A', version: a.info?.version || '1.0.0',
      connectedAt: a.connectedAt, lastSeen: a.lastSeen,
      online: a.ws.readyState === WebSocket.OPEN
    });
  }
  res.json(list);
});

app.get('/api/agents/:id', (req, res) => {
  const a = agents.get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Agente não encontrado' });
  res.json({ id: req.params.id, info: a.info, connectedAt: a.connectedAt,
             lastSeen: a.lastSeen, online: a.ws.readyState === WebSocket.OPEN });
});

app.post('/api/agents/:id/command', (req, res) => {
  const a = agents.get(req.params.id);
  if (!a || a.ws.readyState !== WebSocket.OPEN) {
    return res.status(404).json({ error: 'Agente não conectado' });
  }
  const cmd = { type: 'command', action: req.body.action, data: req.body.data || {},
                cmdId: uuidv4(), timestamp: Date.now() };
  a.ws.send(JSON.stringify(cmd));
  res.json({ ok: true, cmdId: cmd.cmdId });
});

const upload = multer({ dest: '/tmp/felipe-uploads/' });
app.post('/api/agents/:id/file', upload.single('file'), (req, res) => {
  const a = agents.get(req.params.id);
  if (!a || a.ws.readyState !== WebSocket.OPEN) {
    return res.status(404).json({ error: 'Agente não conectado' });
  }
  const fileId = uuidv4();
  fileTransfers.set(fileId, { id: fileId, filename: req.file.originalname,
    size: req.file.size, path: req.file.path, received: 0, agentId: req.params.id,
    createdAt: Date.now() });
  a.ws.send(JSON.stringify({ type: 'file-offer', fileId, filename: req.file.originalname, size: req.file.size }));
  res.json({ ok: true, fileId });
});

app.get('/api/files/:fileId/download', (req, res) => {
  const f = fileTransfers.get(req.params.fileId);
  if (!f) return res.status(404).json({ error: 'Arquivo não encontrado' });
  res.download(f.path, f.filename);
});

// ==========================================
// WEBSOCKET
// ==========================================
wss.on('connection', (ws) => {
  const clientId = uuidv4();
  let isAgent = false;
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'agent-register') {
        isAgent = true;
        agents.set(clientId, { ws, info: msg.info, lastSeen: Date.now(), connectedAt: Date.now() });
        ws.send(JSON.stringify({ type: 'registered', agentId: clientId }));
        broadcastList();
        return;
      }
      if (msg.type === 'heartbeat') {
        if (agents.has(clientId)) agents.get(clientId).lastSeen = Date.now();
        ws.send(JSON.stringify({ type: 'heartbeat-ack' }));
        return;
      }
      if (msg.type === 'file-received') {
        const f = fileTransfers.get(msg.fileId);
        if (f) { try { fs.unlinkSync(f.path); } catch {} fileTransfers.delete(msg.fileId); }
        ws.send(JSON.stringify({ type: 'file-ack', fileId: msg.fileId }));
        return;
      }
      if (msg.targetAgentId) {
        const target = agents.get(msg.targetAgentId);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(JSON.stringify({ ...msg, fromController: clientId }));
          ws.send(JSON.stringify({ type: 'command-sent', targetAgentId: msg.targetAgentId, cmdId: msg.cmdId }));
        } else { ws.send(JSON.stringify({ type: 'error', error: 'Agente não conectado' })); }
        return;
      }
      if (msg.type === 'command' || msg.type === 'screen-data' || msg.type === 'input-event') {
        for (const [id, a] of agents) {
          if (id !== clientId && a.ws.readyState === WebSocket.OPEN) {
            a.ws.send(JSON.stringify({ ...msg, fromController: clientId }));
          }
        }
        return;
      }
    } catch (e) { console.error('[WS]', e.message); }
  });
  ws.on('close', () => { if (isAgent && clientId) { agents.delete(clientId); broadcastList(); } });
  ws.on('error', (err) => console.error('[WS]', err.message));
  ws.send(JSON.stringify({ type: 'agents-list',
    agents: Array.from(agents.entries()).map(([id, a]) => ({
      id, name: a.info?.hostname || 'Desconhecido',
      platform: a.info?.platform || 'N/A', user: a.info?.user || 'N/A',
      online: a.ws.readyState === WebSocket.OPEN })) }));
});

function broadcastList() {
  const list = { type: 'agents-list',
    agents: Array.from(agents.entries()).map(([id, a]) => ({
      id, name: a.info?.hostname || 'Desconhecido',
      platform: a.info?.platform || 'N/A', user: a.info?.user || 'N/A',
      online: a.ws.readyState === WebSocket.OPEN })) };
  wss.clients.forEach(c => { if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify(list)); });
}

setInterval(() => {
  const now = Date.now();
  for (const [id, a] of agents) {
    if (now - a.lastSeen > 300000) { try { a.ws.close(); } catch {} agents.delete(id); broadcastList(); }
  }
}, 60000);

server.listen(PORT, () => console.log(`FELIPE REMOTE CONTROL rodando na porta ${PORT}`));

module.exports = { app, server, wss, agents };
