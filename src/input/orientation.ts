// Intenta fijar la orientación horizontal. Solo funciona en algunos navegadores y casi siempre
// solo con la app instalada o a pantalla completa, así que cualquier fallo se ignora en silencio.

interface LockableOrientation {
  lock?: (orientation: 'landscape') => Promise<void>;
}

export function tryLockLandscape(): void {
  const orientation = screen.orientation as (ScreenOrientation & LockableOrientation) | undefined;
  orientation?.lock?.('landscape').catch(() => {
    // Sin permiso para bloquear: el aviso de «gira el móvil» del CSS hace el resto.
  });
}

interface FullscreenDoc {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
}

interface FullscreenTarget {
  requestFullscreen?: (options?: { navigationUI?: 'hide' }) => Promise<void>;
  webkitRequestFullscreen?: () => void;
}

/** ¿Hay que pedir pantalla completa? Solo en móviles táctiles y si no está ya instalada o completa. */
export function wantsFullscreen(env: {
  coarsePointer: boolean;
  standalone: boolean;
  alreadyFullscreen: boolean;
}): boolean {
  return env.coarsePointer && !env.standalone && !env.alreadyFullscreen;
}

/**
 * En el navegador del móvil, el primer toque pone el juego a pantalla completa (las barras del
 * navegador se comen mucho alto en horizontal). Necesita un gesto del usuario, por eso va en el
 * primer toque. En iPhone no existe para páginas normales: allí hay que instalarla.
 */
export function tryFullscreen(): void {
  const doc = document as Document & FullscreenDoc;
  const el = document.documentElement as HTMLElement & FullscreenTarget;
  const want = wantsFullscreen({
    coarsePointer: window.matchMedia?.('(pointer: coarse)').matches ?? false,
    standalone:
      window.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone)').matches ??
      false,
    alreadyFullscreen: !!(doc.fullscreenElement ?? doc.webkitFullscreenElement),
  });
  if (!want) return;
  if (el.requestFullscreen) {
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(tryLockLandscape)
      .catch(() => {});
  } else {
    el.webkitRequestFullscreen?.();
  }
}
