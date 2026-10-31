// La versión sale de package.json (la inyecta Vite al compilar).
declare const __APP_VERSION__: string;

export const VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
