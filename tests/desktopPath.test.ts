import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_URL, resolveAppPath } from '../electron/appPath.mjs';

const root = path.resolve('/juego/dist');

describe('versión de escritorio: app://forja/ → dist/', () => {
  it('la página de inicio es index.html', () => {
    expect(resolveAppPath(root, APP_URL)).toBe(path.join(root, 'index.html'));
    expect(resolveAppPath(root, 'app://forja/')).toBe(path.join(root, 'index.html'));
  });

  it('las rutas absolutas de Vite caen dentro de dist/', () => {
    expect(resolveAppPath(root, 'app://forja/assets/index-abc.js')).toBe(
      path.join(root, 'assets', 'index-abc.js'),
    );
    expect(resolveAppPath(root, 'app://forja/icons/favicon.png?v=2')).toBe(
      path.join(root, 'icons', 'favicon.png'),
    );
  });

  it('decodifica los espacios y acentos', () => {
    expect(resolveAppPath(root, 'app://forja/a%20b/%C3%B1.png')).toBe(
      path.join(root, 'a b', 'ñ.png'),
    );
  });

  it('nunca sirve nada fuera de dist/', () => {
    expect(resolveAppPath(root, 'app://forja/..%2F..%2Fetc%2Fpasswd')).toBeNull();
    // El parser de URL ya resuelve «%2e%2e» a la raíz: se queda dentro de dist/.
    expect(resolveAppPath(root, 'app://forja/%2e%2e/secreto')).toBe(path.join(root, 'secreto'));
  });

  it('rechaza otros esquemas, otros hosts y direcciones rotas', () => {
    expect(resolveAppPath(root, 'file:///etc/passwd')).toBeNull();
    expect(resolveAppPath(root, 'app://otro/index.html')).toBeNull();
    expect(resolveAppPath(root, 'app://forja/%E0%A4%A')).toBeNull();
    expect(resolveAppPath(root, 'no es una url')).toBeNull();
  });
});

describe('paquetes de escritorio', () => {
  it('macOS sale en un solo paquete universal (nada de elegir Intel o Apple Silicon)', () => {
    const yml = readFileSync('electron-builder.yml', 'utf8');
    const mac = yml.slice(yml.indexOf('\nmac:'), yml.indexOf('\nwin:'));
    const archs = [...mac.matchAll(/arch:\s*\[([^\]]*)\]/g)].map((m) => m[1]!.trim());
    expect(archs).toEqual(['universal']);
  });

  it('macOS va firmado ad hoc y sin runtime endurecido (sin firma, Apple Silicon la mata al abrir)', () => {
    const yml = readFileSync('electron-builder.yml', 'utf8');
    const mac = yml.slice(yml.indexOf('\nmac:'), yml.indexOf('\nwin:'));
    expect(mac).toMatch(/^\s+identity:\s*'-'\s*$/m);
    expect(mac).toMatch(/^\s+hardenedRuntime:\s*false\s*$/m);
  });

  it('Windows sale como instalador (NSIS), no como .zip: cada versión se instala encima', () => {
    const yml = readFileSync('electron-builder.yml', 'utf8');
    const win = yml.slice(yml.indexOf('\nwin:'), yml.indexOf('\nnsis:'));
    expect(win).toMatch(/target:\s*nsis/);
    expect(win).not.toMatch(/target:\s*zip/);
  });

  it('el instalador va por usuario, de un clic, y desinstalar no borra la partida', () => {
    const yml = readFileSync('electron-builder.yml', 'utf8');
    const nsis = yml.slice(yml.indexOf('\nnsis:'));
    expect(yml).toMatch(/^appId:\s*\S+/m);
    expect(nsis).toMatch(/^\s+oneClick:\s*true\s*$/m);
    expect(nsis).toMatch(/^\s+perMachine:\s*false\s*$/m);
    expect(nsis).toMatch(/^\s+deleteAppDataOnUninstall:\s*false\s*$/m);
  });
});
