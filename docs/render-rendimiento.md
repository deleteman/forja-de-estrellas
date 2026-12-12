# Rendimiento del render: Canvas 2D y Pixi

Comparativa de la migración (docs/MIGRACION.md, sesión 6). Misma semilla, misma escena, los dos
renders, en el ordenador y en el móvil.

## Cómo se mide

1. `npm run dev -- --host` y abrir la dirección en el móvil (o `npm run build` + `npx vite preview`).
2. Abrir la escena de referencia con el panel de rendimiento (tecla `f`, tocar el FPS o `&perf=1`).
   La escena arranca en pausa: pulsar ▶ y la velocidad que toque.
3. Esperar 20 s y apuntar lo que dice el panel: fps, ms p50 / p95 del fotograma, ms de trabajo,
   pasos por segundo, draw calls, memoria de texturas y rehorneos por segundo.
4. Repetir con el otro render y, en Pixi, en modo normal y en modo ligero.

| Escena | Canvas | Pixi normal | Pixi ligero |
| --- | --- | --- | --- |
| Región (100 cuerpos, gas, civilizaciones) | `?bench=region&renderer=canvas&perf=1` | `?bench=region&renderer=pixi&quality=normal&perf=1` | `…&quality=light` |
| Sistema (pareja central) | `?bench=system&renderer=canvas&perf=1` | `?bench=system&renderer=pixi&quality=normal&perf=1` | `…&quality=light` |
| Superficie a ×8 (16 px) | `?bench=surface&zoom=16&col=2&row=54&renderer=canvas&perf=1` | `…&renderer=pixi&quality=normal` | `…&quality=light` |
| Superficie a ×1 (minimapa) | `?bench=surface&zoom=2&renderer=canvas&perf=1` | `…&renderer=pixi&quality=normal` | `…&quality=light` |
| Efectos | `?bench=region&fx=supernova&fxDelay=2&renderer=canvas&perf=1` | `…&renderer=pixi&quality=normal` | `…&quality=light` |

`?renderer=` y `?quality=` se recuerdan en el navegador: al acabar, `?quality=auto` vuelve a lo
automático. El filtro de paleta (`?palette=on`) se mide aparte: es lo único que cuesta por píxel de
toda la pantalla.

Nota: la escena de referencia todavía tiene 1 civilización (la del planeta oceánico), no las 20 que
pide MIGRACION.md.

## Resultados

### Móvil

| Fecha | Sesión | Escena | Canvas | Pixi normal | Pixi ligero | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| sesión 1 | cimientos | región | — | 47 fps, trabajo 20 ms, 2,3 k pasos/s | — | a velocidad alta (media) |
| sesión 2 | región | región a ×1 | 60 fps | 60 fps | — | |

Pendiente: la tabla completa de arriba en el móvil, con los ms de trabajo.

### Ordenador (Mac)

| Fecha | Sesión | Escena | Canvas | Pixi normal | Pixi ligero | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| sesión 5 | shaders | región | — | 30 fps (33,3 ms) | 30 fps | monitor secundario de 30 Hz: el límite es la pantalla |
| sesión 5 | shaders | región | — | más de 100 fps | — | monitor principal |

Ojo al medir: el navegador da tantos fotogramas como refresca la pantalla donde está la ventana
(un monitor de 30 Hz da 30 fps con cualquier render), y el ahorro de energía (Chrome, modo de bajo
consumo de macOS, portátil sin enchufar) también los limita a 30. Si los fps no cambian entre
normal y ligero, mirar **ms de trabajo** del panel: si queda muy por debajo del tiempo de
fotograma, el límite no es el juego. La calidad automática también lo sufre: con la ventana en una
pantalla de 30 Hz mide 30 fps y elige ligero (se fuerza con `?quality=normal`).

Pendiente: la tabla completa en Chrome normal (no el de las pruebas sin ventana, que dibuja WebGL
por software).

## Lo que cuesta cada cosa en Pixi

- **Región:** el gas es una textura que solo rehace las celdas que cambian; estrellas, rectángulos
  y textos reutilizan sprites (pocas draw calls). En normal, el brillo es un desenfoque de un
  contenedor aparte (solo si hay algo que brille), la lente un filtro de pantalla completa (solo con
  un agujero negro a la vista) y cada onda otro filtro mientras dura (máximo 4).
- **Superficie:** trozos de 32 × 32 casillas horneados en texturas; a 16 px son 18 texturas de
  512² (unos 20 MB). Solo se rehornea lo que cambia. Encima, el agua (un sprite por casilla de mar a
  la vista) y lo de encima (puntos, nubes, noche) cada fotograma.
- **Filtro de paleta:** 32 comparaciones por píxel de la textura interna (≈ 100 000 píxeles).

## Decisión de render por defecto

Pixi por defecto desde la sesión 6, por decisión del diseñador (en el Mac pasa de 100 fps). El
Canvas sigue disponible con `?renderer=canvas` y como respaldo si no hay WebGL; su borrado es una
sesión aparte. Quedan por marcar las casillas de docs/render-paridad.md y la tabla del móvil.
