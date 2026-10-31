// Guardado en el navegador (localStorage). Todo va envuelto en try/catch: en modo privado o
// sin espacio el juego sigue funcionando, solo que sin guardar.

const KEY = 'forja-de-estrellas:partida';

export function readSave(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writeSave(text: string): boolean {
  try {
    localStorage.setItem(KEY, text);
    return true;
  } catch {
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nada que hacer.
  }
}

/** Llama a `save` cada `everyMs` y también al salir de la app (pestaña oculta o cerrada). */
export function startAutosave(save: () => void, everyMs = 30_000): () => void {
  const timer = setInterval(save, everyMs);
  const onHide = () => {
    if (document.hidden) save();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', save);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', save);
  };
}
