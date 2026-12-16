const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const appDir = __dirname;
const serverLog = path.join(app.getPath('userData'), 'server.log');
const serverProcess = spawn(process.execPath, [path.join(appDir, 'server-admin.js')], {
  cwd: appDir,
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
serverProcess.stdout?.on('data', data => fs.appendFileSync(serverLog, data));
serverProcess.stderr?.on('data', data => fs.appendFileSync(serverLog, data));
serverProcess.on('error', error => fs.writeFileSync(path.join(app.getPath('userData'), 'startup-error.log'), String(error.stack || error), 'utf8'));

app.on('before-quit', () => {
  if (!serverProcess.killed) serverProcess.kill();
});

async function waitForServer(attempt = 0) {
  try {
    const response = await fetch('http://127.0.0.1:3000/');
    if (response.ok) return true;
  } catch (_) {}
  if (attempt >= 40) return false;
  await new Promise(resolve => setTimeout(resolve, 250));
  return waitForServer(attempt + 1);
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 680,
    title: 'MOS Yoshlar — Raqamli Hatlov 2027',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true }
  });
  const ready = await waitForServer();
  if (ready) await win.loadURL('http://127.0.0.1:3000');
  else win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<h2>MOS Yoshlar serveri ishga tushmadi</h2><p>Ilova logini tekshiring.</p>')}`);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
