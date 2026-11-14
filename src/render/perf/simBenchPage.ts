// ?bench=sim: corre la medición de la simulación (simBench.ts) en el navegador, un caso cada vez
// para que la pantalla se refresque entre medias, y enseña el texto encima del juego (en pausa).
import type { Rules } from '../../rules/config';
import {
  PHONE_BENCH,
  benchReport,
  measureBodies,
  measureGas,
  type BodySample,
  type GasSample,
} from './simBench';

/** Presupuesto de la simulación en un fotograma a 60 por segundo (la otra mitad, para dibujar). */
const BUDGET_MS = 8;

export function simBenchFromUrl(search: string): boolean {
  return new URLSearchParams(search).get('bench') === 'sim';
}

export function runSimBenchPage(app: HTMLElement, rules: Rules): void {
  const pre = document.createElement('pre');
  pre.className = 'sim-bench';
  pre.textContent = 'Midiendo la simulación… (unos segundos; no toques nada)';
  app.appendChild(pre);
  const opts = PHONE_BENCH;
  const gas: GasSample[] = [];
  const bodies: BodySample[] = [];
  const jobs: Array<() => void> = [
    ...opts.gasSizes.map(([c, r]) => () => void gas.push(measureGas(c!, r!, opts.reps))),
    ...opts.bodyCounts.map((n) => () => void bodies.push(measureBodies(rules, n, opts.reps, opts.patch))),
  ];
  const next = (k: number) => {
    if (k >= jobs.length) {
      const text = benchReport(gas, bodies, rules, BUDGET_MS);
      pre.textContent = `${text}\n\nListo. Haz una captura y pásasela a Claude.`;
      console.info(text);
      return;
    }
    jobs[k]!();
    pre.textContent = `${benchReport(gas, bodies, rules, BUDGET_MS)}\n\nMidiendo ${k + 2} de ${jobs.length}…`;
    setTimeout(() => next(k + 1), 50);
  };
  setTimeout(() => next(0), 300);
}
