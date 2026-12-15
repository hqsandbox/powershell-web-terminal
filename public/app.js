const messages = {
  zh: {
    connecting: '连接中', live: '已连接', disconnected: '连接已断开',
    exited: 'PowerShell 已退出', replaced: '会话已在另一页面打开', failed: 'PowerShell 启动失败',
    reconnect: '连接', send: '发送', paste: '仅粘贴', command: '输入文字或命令',
    collapse: '收起输入框', quickText: '快捷文字', detach: '脱离 tmux', language: 'English',
    wheelUp: ['滚轮 ↑', '鼠标滚轮向上'], wheelDown: ['滚轮 ↓', '鼠标滚轮向下'],
  },
  en: {
    connecting: 'Connecting', live: 'Connected', disconnected: 'Disconnected',
    exited: 'PowerShell exited', replaced: 'Session opened elsewhere', failed: 'PowerShell failed to start',
    reconnect: 'Connect', send: 'Send', paste: 'Paste only', command: 'Type text or a command',
    collapse: 'Hide input', quickText: 'Quick text', detach: 'Detach tmux', language: '中文',
    wheelUp: ['Wheel ↑', 'Mouse wheel up'], wheelDown: ['Wheel ↓', 'Mouse wheel down'],
  },
};

const terminalElement = document.querySelector('#terminal');
const status = document.querySelector('#status');
const connectButton = document.querySelector('#connect');
const languageButton = document.querySelector('#language');
const shortcutBar = document.querySelector('#shortcuts');
const toggle = document.querySelector('#toggle');
const composer = document.querySelector('#composer');
const input = document.querySelector('#command');
const paste = document.querySelector('#paste');
const submit = document.querySelector('#send');
const detachButton = document.querySelector('[data-key="detach"]');
const wheelUpButton = document.querySelector('[data-wheel="-1"]');
const wheelDownButton = document.querySelector('[data-wheel="1"]');
const keys = {
  interrupt: '\x03', eof: '\x04', escape: '\x1b', tab: '\t',
  up: '\x1b[A', down: '\x1b[B', enter: '\r', detach: '\x02d',
};
let language = localStorage.getItem('language') || (navigator.language.startsWith('zh') ? 'zh' : 'en');
let socket;
let state = 'connecting';
let retry;
let shortcuts = [];

const terminal = new Terminal({
  fontFamily: '"Cascadia Mono", Consolas, monospace',
  fontSize: 14,
  scrollback: 2000,
  theme: { background: '#101418', foreground: '#e5eceb', cursor: '#86e3bb' },
});
const fit = new FitAddon.FitAddon();
terminal.loadAddon(fit);
terminal.open(terminalElement);
const terminalScreen = terminal.element.querySelector('.xterm-screen');
let wheelPosition = { x: 0.5, y: 0.5 };

function render() {
  const text = messages[language];
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  status.textContent = text[state];
  status.dataset.state = state;
  connectButton.hidden = state === 'live' || state === 'connecting';
  connectButton.textContent = text.reconnect;
  input.placeholder = text.command;
  document.querySelector('#command-label').textContent = text.command;
  languageButton.textContent = text.language;
  detachButton.textContent = text.detach;
  wheelUpButton.textContent = text.wheelUp[0];
  wheelUpButton.setAttribute('aria-label', text.wheelUp[1]);
  wheelDownButton.textContent = text.wheelDown[0];
  wheelDownButton.setAttribute('aria-label', text.wheelDown[1]);
  submit.textContent = text.send;
  paste.textContent = text.paste;
  submit.disabled = state !== 'live';
  paste.disabled = state !== 'live';
  for (const button of document.querySelectorAll('#keys button')) button.disabled = state !== 'live';
  renderToggle();
  renderShortcuts();
}

function renderToggle() {
  const text = messages[language];
  toggle.setAttribute('aria-expanded', String(!composer.hidden));
  toggle.textContent = composer.hidden ? (input.value.trim() || text.command) : text.collapse;
}

function setComposer(open) {
  composer.hidden = !open;
  renderToggle();
  if (open) input.focus();
}

function renderShortcuts() {
  shortcutBar.hidden = shortcuts.length === 0;
  shortcutBar.replaceChildren(...shortcuts.map(({ id, type, label, command }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label || command || messages[language].quickText;
    button.disabled = type === 'text' && state !== 'live';
    button.addEventListener('click', () => {
      if (type === 'text') {
        send({ type: 'text', id });
      } else {
        if (input.value !== command) input.value = input.value ? input.value + '\n' + command : command;
        setComposer(true);
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    return button;
  }));
}

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function resize() {
  fit.fit();
  send({ type: 'size', cols: terminal.cols, rows: terminal.rows });
}

function connect() {
  clearTimeout(retry);
  if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) return;
  state = 'connecting';
  render();
  socket = new WebSocket(new URL('/terminal', location.href));
  socket.addEventListener('open', () => {
    terminal.reset();
    state = 'live';
    render();
    resize();
  });
  socket.addEventListener('message', (event) => terminal.write(event.data));
  socket.addEventListener('close', (event) => {
    state = ({ 4001: 'exited', 4002: 'replaced', 4003: 'failed' })[event.code] || 'disconnected';
    render();
    if (state === 'disconnected') retry = setTimeout(connect, 3000);
  });
}

terminal.onData((data) => send({ type: 'input', data }));
new ResizeObserver(resize).observe(terminalElement);
terminal.element.addEventListener('pointerdown', (event) => {
  const bounds = terminalScreen.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  if (x >= 0 && x < 1 && y >= 0 && y < 1) wheelPosition = { x, y };
});

function scrollWheel(direction) {
  const steps = 5;
  const mouseMode = terminal.modes.mouseTrackingMode;
  if (mouseMode === 'none' || mouseMode === 'x10') {
    terminal.scrollLines(direction * steps);
    return;
  }

  const bounds = terminalScreen.getBoundingClientRect();
  const clientX = bounds.left + wheelPosition.x * bounds.width;
  const clientY = bounds.top + wheelPosition.y * bounds.height;
  for (let step = 0; step < steps; step++) {
    terminal.element.dispatchEvent(new WheelEvent('wheel', {
      clientX, clientY, deltaY: direction, deltaMode: WheelEvent.DOM_DELTA_LINE, cancelable: true,
    }));
  }
}

document.querySelector('#keys').addEventListener('click', ({ target }) => {
  if (target.dataset.wheel) {
    scrollWheel(Number(target.dataset.wheel));
    return;
  }
  const key = keys[target.dataset.key];
  if (key) send({ type: 'input', data: key });
});

function sendDraft(enter) {
  if (state !== 'live' || !input.value) return;
  const connection = socket;
  terminal.paste(input.value);
  if (enter) {
    setTimeout(() => {
      if (socket === connection) send({ type: 'input', data: '\r' });
    }, 45);
  }
  input.value = '';
  renderToggle();
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  sendDraft(true);
});
paste.addEventListener('click', () => sendDraft(false));
toggle.addEventListener('click', () => setComposer(composer.hidden));
input.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    setComposer(false);
  } else if (event.key === 'Enter' && !event.shiftKey && !matchMedia('(pointer: coarse)').matches) {
    event.preventDefault();
    sendDraft(true);
  }
});
languageButton.addEventListener('click', () => {
  language = language === 'zh' ? 'en' : 'zh';
  localStorage.setItem('language', language);
  render();
});
connectButton.addEventListener('click', connect);
fetch('/shortcuts.json')
  .then((response) => response.ok ? response.json() : [])
  .then((entries) => { shortcuts = entries; renderShortcuts(); })
  .catch(() => {});
connect();
