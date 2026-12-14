const { app, BrowserWindow, Menu, protocol, session } = require('electron');
const path = require('node:path');
const { HOME, asset, serve } = require('./assets.cjs');

app.enableSandbox();
for (const flag of ['remote-debugging-port', 'remote-debugging-pipe', 'disable-web-security']) {
  app.commandLine.removeSwitch(flag);
}
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-dns-prefetch');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
protocol.registerSchemesAsPrivileged([{
  scheme: 'metro',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);

let window;
function openGame() {
  Menu.setApplicationMenu(null);
  const profile = session.defaultSession;
  // BrowserWindow.spellcheck alone still lets Chromium fetch its dictionary.
  profile.setSpellCheckerEnabled(false);
  profile.setSpellCheckerLanguages([]);
  profile.setSpellCheckerDictionaryDownloadURL(HOME);
  profile.protocol.handle('metro', serve);
  profile.setPermissionRequestHandler((_wc, _permission, reply) => reply(false));
  profile.setPermissionCheckHandler(() => false);
  profile.webRequest.onBeforeRequest(({ url, method }, reply) => {
    reply({ cancel: !asset(url, method) && !url.startsWith('data:image/png;base64,') && !url.startsWith('blob:metro://game/') });
  });
  profile.on('will-download', (event, item) => {
    // A progress export is a local JSON blob with a game-controlled filename.
    if (item.getURL().startsWith('blob:metro://game/') && item.getMimeType() === 'application/json' &&
        /^MetroRush-\d{4}-\d{2}-\d{2}\.json$/.test(item.getFilename())) return;
    if (!item.getURL().startsWith('data:image/png;base64,') ||
        !item.getFilename().toLowerCase().endsWith('.png')) event.preventDefault();
  });

  window = new BrowserWindow({
    title: '地铁冲冲冲', width: 1280, height: 800, minWidth: 800, minHeight: 600,
    icon: path.join(__dirname, 'site', 'icon-512.png'),
    backgroundColor: '#dff1ff', show: false, autoHideMenuBar: true,
    webPreferences: {
      sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true,
      devTools: false, webviewTag: false, navigateOnDragDrop: false,
      allowRunningInsecureContent: false, spellcheck: false,
    },
  });
  const wc = window.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const name of ['will-navigate', 'will-frame-navigate', 'will-redirect', 'will-attach-webview']) {
    wc.on(name, event => event.preventDefault());
  }
  wc.on('before-input-event', (event, input) => {
    if (input.key !== 'F11') return;
    event.preventDefault();
    if (input.type === 'keyDown' && !input.isAutoRepeat) window.setFullScreen(!window.isFullScreen());
  });
  // In Electron preventDefault here overrides the web page's beforeunload veto.
  wc.on('will-prevent-unload', event => event.preventDefault());
  window.on('close', () => profile.flushStorageData());
  window.once('ready-to-show', () => window.show());
  window.on('closed', () => { window = null; });
  return window.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(openGame).catch(error => {
    console.error('无法载入离线游戏', error);
    app.exit(1);
  });
}
