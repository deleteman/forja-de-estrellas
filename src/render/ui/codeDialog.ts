// Diálogo de los códigos de escenario (HTML de verdad, encima del juego):
// - enseñar: el QR con su título, y Compartir (la imagen por la hoja del móvil: WhatsApp...) o
//   Guardar imagen (cómo, según sea la APK o el navegador, en shareImage.ts). Compartir está
//   siempre: si aquí no se puede, al tocarlo dice por qué;
// - pedir: leer un QR con la cámara, desde una foto de la galería o, para los códigos de texto de
//   antes (FE1-), pegarlo.
// window.prompt no se usa: recorta los textos largos.
import type { CodeUi } from '../../share/menuActions';
import { canvasBlob, drawQr, qrFileName } from './qr';
import { looksLikeCode, scanFile, scanImage } from './qrScan';
import { currentShareEnv, saveImage, shareBlockedText, shareImage } from './shareImage';

/** Lo que dice el diálogo tras compartir (si no se podía, lo dice `shareBlockedText`). */
const SHARE_TEXT: Partial<Record<Awaited<ReturnType<typeof shareImage>>, string>> = {
  shared: 'Compartido',
  failed: 'No se pudo compartir: prueba con Guardar imagen',
};

/** Lo que dice el diálogo tras guardar. */
const SAVE_TEXT: Record<Awaited<ReturnType<typeof saveImage>>, string> = {
  saved: 'Imagen guardada en Documentos',
  downloaded: 'Imagen guardada',
  failed: 'No se pudo guardar la imagen',
};

/** Cada cuánto se mira un fotograma de la cámara (ms). */
const SCAN_EVERY_MS = 200;

export class CodeDialog implements CodeUi {
  private readonly dialog: HTMLDialogElement;
  private readonly title: HTMLElement;
  private readonly qr: HTMLCanvasElement;
  private readonly askBox: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly file: HTMLInputElement;
  private readonly text: HTMLTextAreaElement;
  private readonly status: HTMLElement;
  private readonly primary: HTMLButtonElement;
  private readonly secondary: HTMLButtonElement;
  private readonly buttons: Record<'camera' | 'photo' | 'paste', HTMLButtonElement>;
  private onClose: ((value: string | null) => void) | null = null;
  private mode: 'show' | 'ask' = 'show';
  private stream: MediaStream | null = null;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;
  private shownTitle = '';

  constructor(parent: HTMLElement) {
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'name-dialog code-dialog';
    this.dialog.innerHTML = `
      <form method="dialog">
        <label class="title"></label>
        <canvas class="qr" aria-label="Código QR del escenario"></canvas>
        <div class="ask">
          <video class="camera" playsinline muted hidden></video>
          <div class="row">
            <button type="button" class="camera-btn">Cámara</button>
            <button type="button" class="photo-btn">Desde una foto</button>
            <button type="button" class="paste-btn">Pegar código</button>
          </div>
          <input type="file" accept="image/*" hidden>
          <textarea rows="4" spellcheck="false" autocomplete="off" hidden
            placeholder="Pega aquí un código de texto (FE1-...)"></textarea>
        </div>
        <p class="status"></p>
        <div class="row">
          <button type="button" class="primary"></button>
          <button type="button" class="secondary"></button>
          <button value="cancel" type="submit">Cerrar</button>
        </div>
      </form>`;
    parent.appendChild(this.dialog);
    const q = <T extends Element>(sel: string) => this.dialog.querySelector(sel) as T;
    this.title = q('label.title');
    this.qr = q('canvas.qr');
    this.askBox = q('div.ask');
    this.video = q('video.camera');
    this.file = q('input[type=file]');
    this.text = q('textarea');
    this.status = q('.status');
    this.primary = q('button.primary');
    this.secondary = q('button.secondary');
    this.buttons = {
      camera: q('button.camera-btn'),
      photo: q('button.photo-btn'),
      paste: q('button.paste-btn'),
    };
    this.primary.addEventListener('click', () => void this.onPrimary());
    this.secondary.addEventListener('click', () => void this.saveImage());
    this.buttons.camera.addEventListener('click', () => void this.startCamera());
    this.buttons.photo.addEventListener('click', () => this.file.click());
    this.buttons.paste.addEventListener('click', () => this.showPaste());
    this.file.addEventListener('change', () => void this.readPhoto());
    this.dialog.addEventListener('close', () => {
      this.stopCamera();
      this.onClose?.(null);
      this.onClose = null;
    });
  }

  get isOpen(): boolean {
    return this.dialog.open;
  }

  /** Enseña el QR del código, con Compartir (si el móvil sabe) y Guardar imagen. */
  show(code: string, title: string): void {
    this.open('show', title);
    this.shownTitle = title;
    this.status.textContent = 'Haciendo el QR…';
    this.primary.textContent = 'Compartir';
    this.primary.hidden = false;
    this.secondary.textContent = 'Guardar imagen';
    this.secondary.hidden = false;
    drawQr(this.qr, code, title).then(
      () => (this.status.textContent = 'Tu amigo lo abre con «Abrir código» en el menú'),
      () => (this.status.textContent = 'Este universo no cabe en un QR'),
    );
  }

  /** Pide un código: cámara, foto o pegado. Null si se cierra sin abrir ninguno. */
  ask(): Promise<string | null> {
    this.open('ask', 'Abrir un código');
    this.primary.textContent = 'Abrir';
    this.primary.hidden = true;
    this.secondary.hidden = true;
    this.buttons.camera.hidden = !navigator.mediaDevices?.getUserMedia;
    this.status.textContent = 'Enfoca el QR con la cámara o elige la foto que te llegó';
    return new Promise((resolve) => (this.onClose = resolve));
  }

  private open(mode: 'show' | 'ask', title: string): void {
    this.onClose?.(null);
    this.onClose = null;
    this.stopCamera();
    this.mode = mode;
    this.title.textContent = title;
    this.qr.hidden = mode !== 'show';
    this.askBox.hidden = mode !== 'ask';
    this.video.hidden = true;
    this.text.hidden = true;
    this.text.value = '';
    this.file.value = '';
    if (!this.dialog.open) this.dialog.showModal();
  }

  /** Devuelve el código a quien lo pidió y cierra. */
  private finish(code: string): void {
    const done = this.onClose;
    this.onClose = null;
    this.dialog.close();
    done?.(code);
  }

  private async onPrimary(): Promise<void> {
    if (this.mode === 'show') await this.shareImage();
    else if (this.text.value.trim()) this.finish(this.text.value);
  }

  private async qrFile(): Promise<File | null> {
    const blob = await canvasBlob(this.qr);
    return blob ? new File([blob], qrFileName(this.shownTitle), { type: 'image/png' }) : null;
  }

  private async shareImage(): Promise<void> {
    const file = await this.qrFile();
    if (!file) return;
    const result = await shareImage(file, this.shownTitle);
    const text = SHARE_TEXT[result] ?? shareBlockedText(currentShareEnv(file));
    if (text) this.status.textContent = text;
  }

  private async saveImage(): Promise<void> {
    const file = await this.qrFile();
    if (!file) return;
    this.status.textContent = SAVE_TEXT[await saveImage(file)];
  }

  private showPaste(): void {
    this.stopCamera();
    this.text.hidden = false;
    this.primary.hidden = false;
    this.text.focus();
  }

  private async readPhoto(): Promise<void> {
    const file = this.file.files?.[0];
    if (!file) return;
    this.status.textContent = 'Buscando el QR en la foto…';
    const code = await scanFile(file).catch(() => null);
    if (code) this.finish(code);
    else this.status.textContent = 'No encontré ningún código en esa foto';
    this.file.value = '';
  }

  private async startCamera(): Promise<void> {
    if (this.stream) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
    } catch {
      this.status.textContent = 'No se pudo abrir la cámara: prueba con una foto';
      return;
    }
    this.text.hidden = true;
    this.primary.hidden = true;
    this.video.srcObject = this.stream;
    this.video.hidden = false;
    await this.video.play().catch(() => {});
    this.status.textContent = 'Enfoca el QR';
    const canvas = document.createElement('canvas');
    const tick = async () => {
      if (!this.stream) return;
      const { videoWidth: w, videoHeight: h } = this.video;
      const code = w > 0 ? await scanImage(canvas, this.video, w, h).catch(() => null) : null;
      if (looksLikeCode(code)) this.finish(code);
      else this.scanTimer = setTimeout(() => void tick(), SCAN_EVERY_MS);
    };
    void tick();
  }

  private stopCamera(): void {
    if (this.scanTimer) clearTimeout(this.scanTimer);
    this.scanTimer = null;
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
    this.video.srcObject = null;
    this.video.hidden = true;
  }
}
