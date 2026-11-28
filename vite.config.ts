import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { qrcode } from 'vite-plugin-qrcode';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

// En GitHub Pages el juego vive en /<nombre-del-repo>/. El workflow pasa BASE_PATH;
// en local se sirve desde la raíz.
const base = process.env.BASE_PATH ?? '/';
// En la versión de escritorio (Electron, DESKTOP=1) no hay service worker: el juego ya va dentro.
const desktop = process.env.DESKTOP === '1';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    host: true,
  },
  plugins: [
    qrcode(),
    VitePWA({
      disable: desktop,
      registerType: 'autoUpdate',
      includeAssets: ['icons/favicon.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Forja de Estrellas',
        short_name: 'Forja',
        description:
          'Eres el dios de un rincón vacío de la galaxia. El oro lo tienes que fabricar tú.',
        lang: 'es',
        // Sin barras del sistema; donde no exista (iPhone), se comporta como standalone.
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#000000',
        theme_color: '#000000',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,json,svg,woff2}'],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
