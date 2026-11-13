// Compartir la imagen del QR: en la APK por la hoja de Android, en el navegador solo en páginas
// seguras, y si no se puede, el botón dice por qué (no desaparece).
import { describe, expect, it } from 'vitest';
import { shareBlockedText, shareWay, type ShareEnv } from '../src/render/ui/shareImage';

const env = (e: Partial<ShareEnv>): ShareEnv => ({
  native: false,
  secure: true,
  canShareFiles: true,
  ...e,
});

describe('cómo se comparte la imagen del QR', () => {
  it('en la APK, siempre por la hoja de Android (aunque el navegador de dentro no sepa)', () => {
    expect(shareWay(env({ native: true, secure: false, canShareFiles: false }))).toBe('native');
    expect(shareBlockedText(env({ native: true, canShareFiles: false }))).toBeNull();
  });

  it('en el navegador, solo en una página segura que sepa compartir archivos', () => {
    expect(shareWay(env({}))).toBe('web');
    expect(shareWay(env({ secure: false }))).toBe('none');
    expect(shareWay(env({ canShareFiles: false }))).toBe('none');
  });

  it('si no se puede, dice por qué y qué hacer', () => {
    // El servidor de desarrollo por la red (http://192.168…) no es seguro.
    expect(shareBlockedText(env({ secure: false }))).toContain('https');
    expect(shareBlockedText(env({ canShareFiles: false }))).toContain('guarda la imagen');
    expect(shareBlockedText(env({}))).toBeNull();
  });
});
