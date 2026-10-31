# Forja de Estrellas

> Eres el dios de un rincón vacío de la galaxia. Lo único que existe es hidrógeno.
> El oro lo tienes que fabricar tú.

Simulador de dios en 2D para móvil (en horizontal). Diseño en [docs/GDD.md](docs/GDD.md),
plan por fases en [docs/PLAN.md](docs/PLAN.md).

## Jugar en el móvil desde casa

```bash
npm install
npm run dev -- --host
```

La terminal muestra la dirección de red (`http://192.168.x.x:5173/`) y un **código QR**:
escanéalo con la cámara del móvil (tiene que estar en la misma Wi-Fi que el ordenador).
Cada vez que guardas un archivo, el móvil se actualiza solo.

## Cómo se juega (fase 1)

- **Pincel**: arrastra para pintar hidrógeno. Tócalo otra vez para cambiar el tamaño (3 tamaños,
  compartidos con Borrar).
- **Comprimir**: mantén el dedo sobre el gas; se forma una bola que crece. Al soltar se enciende si
  tiene masa suficiente. Encima de una estrella que ya existe, la alimenta y crece.
- **Empujar** (se gana con «Hágase la luz»): arrastra desde una estrella y suelta.
- **Ficha**: toca el gas para ver su masa; tocar una estrella con cualquier poder abre su ficha.
- **Nombrar**: toca una estrella para ponerle nombre.
- Dos dedos: mover y hacer zoom. En ordenador: rueda para zoom, botón derecho para mover,
  espacio para pausar y teclas 1–4 para las velocidades.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev -- --host` | Servidor de desarrollo accesible desde el móvil |
| `npm test` | Pruebas (tienen que estar en verde antes de cada commit) |
| `npm run check` | Tipos + pruebas + lint de una vez |
| `npm run build` | Compila la versión publicable en `dist/` |
| `npm run preview` | Sirve `dist/` para probar la versión compilada |
| `npm run format` | Formatea el código con Prettier |

## Qué puede tocar el diseñador

- `data/rules.json`: todos los números del juego (masas, duraciones, probabilidades). Lo más útil
  para ajustar «cómo se siente»: `gas.gasToSolar` (cuánto gas hace falta por sol),
  `gas.paintRate`, `gas.compressRate`, `stars.radiusBase` y `sim.stepYears` (velocidad del tiempo).
- `data/stars.json`: nombre y color de cada tipo de estrella.
- `data/elements.json`: las 118 fichas de la tabla periódica.
- `data/achievements.json` y `data/scenarios.json`: logros y escenarios.
- `art/`: sprites (8 × 8), medallas (16 × 16) y el icono (`art/icon.png`, 32 × 32).

El icono que usa la app vive en `public/icons/` (192, 512, apple-touch y favicon). Para cambiarlo,
exporta el dibujo de Piskel escalado a esos tamaños con el mismo nombre de archivo.

## Publicar (GitHub Pages)

Cada `git push` a `main` ejecuta las pruebas y publica en
`https://<usuario>.github.io/<nombre-del-repo>/`.

Configuración a mano, una sola vez:

1. Crear el repositorio en GitHub (público) y subir el código:
   ```bash
   git remote add origin git@github.com:<usuario>/forja-de-estrellas.git
   git push -u origin main
   ```
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Esperar a que termine la acción en la pestaña **Actions** y abrir la URL en el móvil.
4. Instalar: en Android (Chrome) menú ⋮ → *Añadir a pantalla de inicio*; en iPhone (Safari)
   botón Compartir → *Añadir a pantalla de inicio*.
