// Versión de escritorio (Electron): abre dist/ en una ventana propia. El juego se sirve desde
// app://forja/ (esquema seguro y estándar) para que las rutas absolutas de Vite funcionen,
// `localStorage` tenga un origen fijo (el guardado sobrevive) y la página cuente como segura.
import { app, BrowserWindow, net, protocol, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP_HOST, APP_SCHEME, APP_URL, resolveAppPath } from './appPath.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 640,
    minHeight: 400,
    backgroundColor: '#000000',
    title: 'Forja de Estrellas',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  // Los enlaces externos van al navegador, no a una ventana nueva del juego.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(`${APP_SCHEME}://${APP_HOST}/`)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // F11 alterna pantalla completa (en macOS también vale el botón verde).
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
  void win.loadURL(APP_URL);
}

app.whenReady().then(() => {
  protocol.handle(APP_SCHEME, (request) => {
    const file = resolveAppPath(root, request.url);
    if (!file) return new Response('No encontrado', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
