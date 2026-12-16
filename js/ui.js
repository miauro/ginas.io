import { esc, fmtNum } from './util.js';

/** Registro de acciones (clic) y cambios (input) por delegación. */
export const acciones = {};
export const cambios = {};

/** Estado efímero de la interfaz (no se guarda). */
export const ui = { abiertos: new Set(), notas: new Set(), calAbierto: null, draft: null, draftModo: null };

export const ic = (n, extra = '') => `<i class="ph ph-${n} ${extra}"></i>`;

export function stepper({ a, c, val, dec, attrs = '', w = '' }) {
  const v = val == null || val === '' ? '' : fmtNum(val, dec);
  return `<div class="stp ${w}">
    <button type="button" data-a="${a}" data-d="-1" ${attrs} aria-label="menos">${ic('minus')}</button>
    <input type="text" inputmode="decimal" value="${esc(v)}" data-c="${c}" ${attrs}>
    <button type="button" data-a="${a}" data-d="1" ${attrs} aria-label="más">${ic('plus')}</button>
  </div>`;
}

export const chk = (on, a, attrs = '') =>
  `<button type="button" class="chk ${on ? 'on' : ''}" data-a="${a}" ${attrs} aria-pressed="${on}"><i class="ph-fill ph-check-fat"></i></button>`;

const ESTADOS = { completada: 'Completada', parcial: 'Parcial', pendiente: 'Pendiente', saltada: 'Saltada' };
export const pill = (e) => `<span class="pill ${e}">${ESTADOS[e]}</span>`;

export const lastre = (def) => /lastr/i.test(def.nombre);
export const fmtKg = (kg, def) => (kg == null ? '— kg' : `${def && lastre(def) ? '+' : ''}${fmtNum(kg)} kg`);
