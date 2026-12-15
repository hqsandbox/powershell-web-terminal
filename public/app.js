const messages = {
  zh: {
    connecting: '连接中', live: '已连接', disconnected: '连接已断开',
    exited: 'PowerShell 已退出', replaced: '会话已在另一页面打开', failed: 'PowerShell 启动失败',
    reconnect: '连接', send: '发送', command: '输入 PowerShell 命令', language: 'English',
  },
  en: {
    connecting: 'Connecting', live: 'Connected', disconnected: 'Disconnected',
    exited: 'PowerShell exited', replaced: 'Session opened elsewhere', failed: 'PowerShell failed to start',
    reconnect: 'Connect', send: 'Send', command: 'Enter a PowerShell command', language: '中文',
  },
};

const terminalElement = document.querySelector('#terminal');
const status = document.querySelector('#status');
const connectButton = document.querySelector('#connect');
const languageButton = document.querySelector('#language');
const input = document.querySelector('#command');
const submit = document.querySelector('#send');
const shortcuts = { interrupt: '\x03', escape: '\x1b', tab: '\t', up: '\x1b[A', down: '\x1b[B', enter: '\r' };
let language = localStorage.getItem('language') || (navigator.language.startsWith('zh') ? 'zh' : 'en');
let socket;
let state = 'connecting';
let retry;

const terminal = new Terminal({
  fontFamily: '"Cascadia Mono", Consolas, monospace',
  fontSize: 14,
  scrollback: 2000,
  theme: { background: '#101418', foreground: '#e5eceb', cursor: '#86e3bb' },
});
const fit = new FitAddon.FitAddon();
terminal.loadAddon(fit);
terminal.open(terminalElement);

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
  submit.textContent = text.send;
  submit.disabled = state !== 'live';
  for (const button of document.querySelectorAll('#keys button')) button.disabled = state !== 'live';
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
document.querySelector('#keys').addEventListener('click', ({ target }) => {
  const key = shortcuts[target.dataset.key];
  if (key) send({ type: 'input', data: key });
});
document.querySelector('#composer').addEventListener('submit', (event) => {
  event.preventDefault();
  if (state !== 'live' || !input.value.trim()) return;
  send({ type: 'input', data: input.value + '\r' });
  input.value = '';
});
languageButton.addEventListener('click', () => {
  language = language === 'zh' ? 'en' : 'zh';
  localStorage.setItem('language', language);
  render();
});
connectButton.addEventListener('click', connect);
connect();
