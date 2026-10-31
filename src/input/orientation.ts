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
