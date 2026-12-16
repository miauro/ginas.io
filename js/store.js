const KEY = 'b27-data';
let state = null;
let onSave = () => {};

export const getState = () => state;
export const setOnSave = (fn) => { onSave = fn; };

function normalizar(s) {
  s.tests ??= [];
  s.descansos ??= [];
  s.peso ??= [];
  s.registros ??= {};
  s.catalogoCircuitos ??= [];
  s.calentamiento ??= [];
  for (const b of s.bloques) {
    b.semanas ??= [1, 2, 3, 4].map((n) => ({ id: n, n }));
    b.semana4 ??= { juevesOmitir: [] };
  }
  return s;
}

export async function cargar() {
  const raw = localStorage.getItem(KEY);
  if (raw) state = JSON.parse(raw);
  else {
    state = await fetch('./data/inicial.json').then((r) => r.json());
    localStorage.setItem(KEY, JSON.stringify(state));
  }
  return normalizar(state);
}

/** Guarda tras un cambio del usuario: marca fecha y avisa a la sincronización. */
export function guardar() {
  state.updatedAt = new Date().toISOString();
  localStorage.setItem(KEY, JSON.stringify(state));
  onSave();
}

/** Sustituye todos los datos (importación o descarga del Gist). */
export function reemplazar(nuevo) {
  state = normalizar(nuevo);
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function validar(obj) {
  return obj && Array.isArray(obj.bloques) && obj.bloques.length && typeof obj.registros === 'object';
}
