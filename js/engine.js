import { addDays, mondayOf, todayISO, round25, clone } from './util.js';

export const DIAS = ['L', 'X', 'J'];
export const DIA_NOMBRE = { L: 'Lunes', X: 'Miércoles', J: 'Jueves' };
export const DIA_OFFSET = { L: 0, X: 2, J: 3 };
export const FASES = { base: 'Base', fuerza: 'Fuerza', mantener: 'Mantener', especifica: 'Específica' };

export const regKey = (bn, wid, d) => `${bn}|${wid}|${d}`;
export const bloqueN = (state, n) => state.bloques.find((b) => b.numero === n);
export const ultimoBloque = (state) => state.bloques[state.bloques.length - 1];

/* ---------- Calendario ---------- */

export function semanasDe(state, bloque) {
  const out = [];
  let lunes = bloque.fechaInicio;
  for (const w of bloque.semanas) {
    while (state.descansos.includes(lunes)) lunes = addDays(lunes, 7);
    out.push({ ...w, lunes });
    lunes = addDays(lunes, 7);
  }
  return out;
}

export const finBloque = (state, b) => {
  const ws = semanasDe(state, b);
  return addDays(ws[ws.length - 1].lunes, 6);
};

export function inicioSiguiente(state, b) {
  let l = addDays(finBloque(state, b), 1);
  while (state.descansos.includes(l)) l = addDays(l, 7);
  return l;
}

/** Lista cronológica de semanas de bloque y de descanso. */
export function calendario(state) {
  const items = [];
  for (const b of state.bloques) for (const w of semanasDe(state, b)) items.push({ tipo: 'bloque', bloque: b, semana: w, lunes: w.lunes });
  for (const l of state.descansos) items.push({ tipo: 'descanso', lunes: l });
  return items.sort((a, b) => (a.lunes < b.lunes ? -1 : a.lunes > b.lunes ? 1 : 0));
}

export const localizar = (state, iso) => calendario(state).find((i) => i.lunes === mondayOf(iso)) || null;
export const fechaPlan = (w, d) => addDays(w.lunes, DIA_OFFSET[d]);
export const semanaPasada = (w, hoy = todayISO()) => addDays(w.lunes, 7) <= hoy;
export const esSesionTest = (w, d) => w.n === 4 && d === 'J';

export function diaDe(b, exId) {
  return DIAS.find((d) => (b.sesiones[d] || []).some((e) => e.id === exId));
}
export function defDe(b, exId) {
  for (const d of DIAS) {
    const e = (b.sesiones[d] || []).find((x) => x.id === exId);
    if (e) return e;
  }
  return null;
}

/* ---------- Registros ---------- */

export function ejReg(state, b, w, exId) {
  const d = diaDe(b, exId);
  if (!d) return null;
  const reg = state.registros[regKey(b.numero, w.id, d)];
  if (!reg || reg.saltada) return null;
  return reg.ejercicios?.[exId] || null;
}

const okSeries = (ej) => (ej?.series || []).filter((s) => s && s.ok);
export const tieneSeries = (ej) => okSeries(ej).length > 0;

export function kgRegistrado(ej) {
  const kgs = okSeries(ej).map((s) => s.kg).filter((v) => v != null);
  if (!kgs.length) return null;
  const cnt = new Map();
  for (const k of kgs) cnt.set(k, (cnt.get(k) || 0) + 1);
  let best = null, bc = 0;
  for (const [k, c] of cnt) if (c > bc || (c === bc && k > best)) { best = k; bc = c; }
  return best;
}

export function cumplido(ej) {
  const ok = okSeries(ej);
  if (!ok.length) return false;
  const obj = ej.obj || {};
  if (obj.series && ok.length < obj.series) return false;
  if (typeof obj.reps === 'number' && ok.some((s) => (s.reps ?? 0) < obj.reps)) return false;
  return true;
}

export function ejHecho(ej, def, p) {
  if (!ej) return false;
  if (ej.hecho) return true;
  if (def.formato === 'cuerda') {
    const s = p.salidas || 0, c = p.cronos || 0;
    if (!s && !c) return false;
    return (ej.salidas || []).filter(Boolean).length >= s && (ej.cronos || []).filter((v) => v != null).length >= c;
  }
  if (def.formato === 'circuito' || def.formato === 'bloque_libre') return false;
  return p.series ? okSeries(ej).length >= p.series : false;
}

export function conDatos(reg) {
  if (!reg) return false;
  if ((reg.calentamiento || []).some(Boolean)) return true;
  if (reg.tests && (reg.tests.cronos?.some((v) => v != null) || reg.tests.rm3?.ok || reg.tests.max?.ok)) return true;
  return Object.values(reg.ejercicios || {}).some((e) =>
    e.hecho || okSeries(e).length || (e.salidas || []).some(Boolean) || (e.cronos || []).some((v) => v != null));
}

export const testsCompletos = (reg) => {
  const t = reg?.tests;
  return !!(t && t.cronos?.some((v) => v != null) && t.rm3?.ok && t.max?.ok);
};

/* ---------- Prescripción ---------- */

const num = (v) => (typeof v === 'number' ? v : null);

export function kgPlantilla(prog, n) {
  const t = prog.semanas[n - 1] || {};
  if (typeof t.kg === 'number') return t.kg;
  if (t.kg === '+2.5' && n > 1) {
    const p = kgPlantilla(prog, n - 1);
    return p == null ? null : p + 2.5;
  }
  return null;
}

function kgSemana(state, b, ws, idx, def, prog) {
  const w = ws[idx];
  if (idx === 0) return kgPlantilla(prog, w.n);
  const prevW = ws[idx - 1];
  const ej = ejReg(state, b, prevW, def.id);
  // Semana repetida: misma carga que la anterior.
  if (prevW.n === w.n) return (tieneSeries(ej) ? kgRegistrado(ej) : null) ?? kgSemana(state, b, ws, idx - 1, def, prog);
  if (ej && tieneSeries(ej)) {
    const kg = kgRegistrado(ej);
    if (kg != null) {
      if (cumplido(ej)) return kg + 2.5;
      const ant = idx >= 2 ? ejReg(state, b, ws[idx - 2], def.id) : null;
      if (ant && tieneSeries(ant) && !cumplido(ant) && kgRegistrado(ant) === kg) return round25(kg * 0.9);
      return kg;
    }
  }
  const p = kgSemana(state, b, ws, idx - 1, def, prog);
  if (p == null) return null;
  return semanaPasada(prevW) ? p : p + 2.5;
}

function repsSemana(state, b, ws, idx, def, prog) {
  const w = ws[idx];
  const t = prog.semanas[w.n - 1] || {};
  if (idx === 0) return t.reps ?? def.reps;
  const prevW = ws[idx - 1];
  const ej = ejReg(state, b, prevW, def.id);
  if (prevW.n === w.n) return ej?.obj?.reps ?? repsSemana(state, b, ws, idx - 1, def, prog);
  if (ej && tieneSeries(ej)) {
    const r = ej.obj?.reps ?? repsSemana(state, b, ws, idx - 1, def, prog);
    return cumplido(ej) ? r + 1 : r;
  }
  const p = repsSemana(state, b, ws, idx - 1, def, prog);
  return semanaPasada(prevW) ? p : p + 1;
}

export function kgSemana1(state, b, exId) {
  const prog = b.progresion.find((p) => p.ejercicioId === exId);
  const w1 = semanasDe(state, b).find((w) => w.n === 1);
  const ej = w1 && ejReg(state, b, w1, exId);
  const kg = ej && kgRegistrado(ej);
  return kg ?? (prog ? kgPlantilla(prog, 1) : null);
}

export function prescribir(state, b, w, def) {
  const prog = b.progresion.find((p) => p.ejercicioId === def.id);
  const n = w.n;
  if (def.rol === 'fijo' && prog) {
    const t = prog.semanas[n - 1] || {};
    if (t.omitir) return { omitir: true };
    if (prog.tipo === 'registro') return { salidas: t.salidas ?? def.salidas ?? 0, cronos: t.cronos ?? def.cronos ?? 0 };
    const out = { series: t.series ?? def.series, reps: t.reps ?? def.reps };
    const ws = semanasDe(state, b);
    const idx = ws.findIndex((x) => x.id === w.id);
    if (prog.tipo === 'carga') {
      out.kg = n === 4 ? (t.kg === 'semana1' ? kgSemana1(state, b, def.id) : num(t.kg)) : kgSemana(state, b, ws, idx, def, prog);
    } else if (prog.tipo === 'reps' && n !== 4) {
      out.reps = repsSemana(state, b, ws, idx, def, prog);
    }
    return out;
  }
  const p = { series: def.series, reps: def.reps, segundos: def.segundos };
  if (def.formato === 'cuerda') return { salidas: def.salidas ?? 0, cronos: def.cronos ?? 0 };
  // Semana 4: una serie menos, salvo lo que se hace tras los tests del jueves.
  if (n === 4 && def.series && diaDe(b, def.id) !== 'J') p.series = Math.min(def.series, Math.max(def.series - 1, 2));
  if (def.formato === 'circuito') p.semana4 = n === 4;
  return p;
}

export function vueltasCircuito(circ, p) {
  if (!circ) return null;
  return p.semana4 ? Math.min(circ.vueltas, Math.max(circ.vueltas - 1, 2)) : circ.vueltas;
}

/** Ejercicios de una sesión con su prescripción (la congelada en el registro si existe). */
export function sesion(state, b, w, d) {
  const reg = state.registros[regKey(b.numero, w.id, d)];
  const test = esSesionTest(w, d);
  const omit = test ? b.semana4?.juevesOmitir || [] : [];
  const items = [];
  for (const def of b.sesiones[d] || []) {
    if (omit.includes(def.id)) continue;
    const p = reg?.ejercicios?.[def.id]?.obj || prescribir(state, b, w, def);
    if (p.omitir) continue;
    items.push({ def, p });
  }
  return { reg, test, items };
}

export function estadoSesion(state, b, w, d, hoy = todayISO()) {
  const { reg, test, items } = sesion(state, b, w, d);
  if (reg?.saltada) return 'saltada';
  if (!conDatos(reg)) return semanaPasada(w, hoy) ? 'saltada' : 'pendiente';
  const todos = items.every((i) => ejHecho(reg.ejercicios?.[i.def.id], i.def, i.p));
  return todos && (!test || testsCompletos(reg)) ? 'completada' : 'parcial';
}

/** Qué sesión toca hoy. */
export function sesionHoy(state, hoy = todayISO()) {
  const it = localizar(state, hoy);
  if (!it) {
    const cal = calendario(state).filter((i) => i.tipo === 'bloque');
    if (cal.length && hoy < cal[0].lunes) return { b: cal[0].bloque, w: cal[0].semana, d: 'L', antes: true };
    return { fuera: true };
  }
  if (it.tipo === 'descanso') return { descanso: true, lunes: it.lunes };
  const b = it.bloque, w = it.semana;
  for (const d of DIAS) {
    const reg = state.registros[regKey(b.numero, w.id, d)];
    if (reg && !reg.saltada && reg.fecha === hoy && conDatos(reg)) return { b, w, d };
  }
  for (const d of DIAS) if (estadoSesion(state, b, w, d, hoy) === 'pendiente') return { b, w, d };
  return { b, w, semanaHecha: true };
}

/* ---------- Tests ---------- */

export function sincronizarTests(state, b, reg) {
  const t = reg.tests || {};
  const cr = (t.cronos || []).filter((v) => v != null);
  const entry = { bloque: b.numero, fecha: reg.fecha };
  if (cr.length) entry.cuerdaCortaSeg = Math.min(...cr);
  if (t.rm3?.ok && t.rm3.kg != null) entry.rm3LastradaKg = t.rm3.kg;
  if (t.max?.ok && t.max.reps != null) entry.dominadasMax = t.max.reps;
  state.tests = state.tests.filter((x) => x.bloque !== b.numero);
  if (Object.keys(entry).length > 2) state.tests.push(entry);
  state.tests.sort((a, c) => a.bloque - c.bloque);
}

export const ultimoTest = (state, campo) => {
  for (let i = state.tests.length - 1; i >= 0; i--) if (state.tests[i][campo] != null) return state.tests[i][campo];
  return null;
};

/* ---------- Transición entre bloques ---------- */

export function borradorSiguiente(state) {
  const prev = ultimoBloque(state);
  const nb = clone(prev);
  nb.numero = prev.numero + 1;
  nb.fechaInicio = inicioSiguiente(state, prev);
  nb.semanas = [1, 2, 3, 4].map((n) => ({ id: n, n }));
  const test = state.tests.find((t) => t.bloque === prev.numero) || {};
  const ws = semanasDe(state, prev);
  const ultima = (n) => [...ws].reverse().find((w) => w.n === n);
  const primera = (n) => ws.find((w) => w.n === n);

  for (const prog of nb.progresion) {
    const id = prog.ejercicioId;
    const prevProg = prev.progresion.find((p) => p.ejercicioId === id);
    if (id === 'dominada-lastrada' && test.rm3LastradaKg != null) {
      const rm = test.rm3LastradaKg;
      const f = [rm - 5, rm - 2.5, rm];
      for (let s = 0; s < 3; s++) {
        const ant = kgPlantilla(prevProg, s + 1);
        prog.semanas[s].kg = round25(ant == null ? f[s] : Math.min(f[s], ant + 2.5));
      }
      prog.semanas[3] = { ...prog.semanas[3], kg: 'semana1' };
    } else if (id === 'dominadas-volumen' && test.dominadasMax != null) {
      const r = Math.floor(test.dominadasMax * 0.5);
      prog.semanas = [
        { series: 5, reps: r }, { series: 5, reps: r + 1 }, { series: 5, reps: r + 2 }, { series: 3, reps: 5 },
      ];
    } else if (prog.tipo === 'carga' && id !== 'dominada-lastrada') {
      const w1 = primera(1), w2 = ultima(2), w3 = ultima(3);
      const e3 = w3 && ejReg(state, prev, w3, id);
      const src = e3 && cumplido(e3) ? w2 && ejReg(state, prev, w2, id) : w1 && ejReg(state, prev, w1, id);
      const kg = src ? kgRegistrado(src) : null;
      prog.semanas[0] = { ...prog.semanas[0], kg: kg ?? kgPlantilla(prevProg, 1) };
      prog.semanas[1] = { ...prog.semanas[1], kg: '+2.5' };
      prog.semanas[2] = { ...prog.semanas[2], kg: '+2.5' };
    }
  }
  return nb;
}

/* ---------- Historial para gráficas ---------- */

/** Registros de un ejercicio en orden cronológico: [{fecha, bloque, semana, ej}] */
export function historial(state, exId) {
  const out = [];
  for (const reg of Object.values(state.registros)) {
    if (reg.saltada) continue;
    const ej = reg.ejercicios?.[exId];
    if (ej) out.push({ fecha: reg.fecha, bloque: reg.bloque, semana: reg.semana, ej, reg });
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}

/** Últimos valores registrados de un ejercicio (para prerrellenar libres). */
export function ultimoEj(state, exId, antesDe) {
  const h = historial(state, exId).filter((x) => !antesDe || x.fecha < antesDe);
  for (let i = h.length - 1; i >= 0; i--) if (h[i].ej.series?.some((s) => s?.ok) || h[i].ej.circuito) return h[i].ej;
  return null;
}
