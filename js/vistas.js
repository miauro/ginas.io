import { getState, guardar } from './store.js';
import {
  DIAS, DIA_NOMBRE, FASES, regKey, bloqueN, ultimoBloque, semanasDe, calendario, localizar, sesion, sesionHoy,
  estadoSesion, ejHecho, fechaPlan, conDatos, diaDe, defDe, tieneSeries, kgRegistrado, cumplido, historial,
} from './engine.js';
import { todayISO, addDays, fmtFecha, fmtRango, fmtNum, esc } from './util.js';
import { acciones, ic, pill, fmtKg } from './ui.js';
import { renderSesion } from './sesion.js';
import { lineChart } from './charts.js';

let rerender = () => {};
export const setRerenderVistas = (fn) => { rerender = fn; };

/* ---------- Hoy ---------- */

function filasSesiones(s, b, w) {
  return DIAS.map((d) => {
    const { reg, items } = sesion(s, b, w, d);
    const est = estadoSesion(s, b, w, d);
    const n = items.filter((i) => ejHecho(reg?.ejercicios?.[i.def.id], i.def, i.p)).length;
    const fecha = reg && conDatos(reg) ? reg.fecha : fechaPlan(w, d);
    return `<a class="card fila ses-row" href="#/sesion/${b.numero}/${w.id}/${d}">
      <div><b>${DIA_NOMBRE[d]}</b><div class="mut sm">${fmtFecha(fecha, true)} · ${n}/${items.length}</div></div>${pill(est)}</a>`;
  }).join('');
}

const btnNuevoBloque = (s) => `<a class="btn pri" href="#/editor/nuevo">${ic('plus')} Crear bloque ${ultimoBloque(s).numero + 1}</a>`;

export function vistaHoy() {
  const s = getState();
  const r = sesionHoy(s);
  if (r.fuera) {
    const ub = ultimoBloque(s);
    return { sub: `Bloque ${ub.numero} terminado`, html: `<section class="card vacio-card"><h2>Bloque ${ub.numero} terminado</h2>${btnNuevoBloque(s)}</section>` };
  }
  if (r.descanso) {
    return { sub: 'Descanso', html: `<section class="card vacio-card"><h2>Semana de descanso</h2><div class="mut">${fmtRango(r.lunes, addDays(r.lunes, 6))}</div></section>` };
  }
  const { b, w } = r;
  const sub = `Bloque ${b.numero} · Semana ${w.n}`;
  if (r.semanaHecha) {
    let h = `<div class="ses-head"><div><h1>Semana ${w.n} hecha</h1><div class="mut">${fmtRango(w.lunes, addDays(w.lunes, 6))}</div></div></div>${filasSesiones(s, b, w)}`;
    const ws = semanasDe(s, b);
    if (b === ultimoBloque(s) && ws[ws.length - 1].id === w.id) h += btnNuevoBloque(s);
    return { sub, html: h };
  }
  return { sub, html: renderSesion(b.numero, w.id, r.d) };
}

export function vistaSesion(bn, wid, d) {
  const s = getState();
  const b = bloqueN(s, bn);
  const w = b && semanasDe(s, b).find((x) => x.id === wid);
  if (!w || !DIAS.includes(d)) return { sub: '', html: '<div class="vacio">No existe</div>' };
  return { sub: `Bloque ${b.numero} · Semana ${w.n}`, html: `<a class="volver" href="#/semana/${bn}/${wid}">${ic('caret-left')} Semana</a>${renderSesion(bn, wid, d)}` };
}

/* ---------- Semana ---------- */

export function vistaSemana(a, b2) {
  const s = getState();
  const cal = calendario(s);
  let idx;
  if (a === 'd') idx = cal.findIndex((i) => i.tipo === 'descanso' && i.lunes === b2);
  else if (a != null) idx = cal.findIndex((i) => i.tipo === 'bloque' && i.bloque.numero === +a && i.semana.id === +b2);
  else {
    const it = localizar(s, todayISO());
    idx = it ? cal.indexOf(cal.find((i) => i.lunes === it.lunes)) : todayISO() < cal[0].lunes ? 0 : cal.length - 1;
  }
  if (idx < 0) idx = 0;
  const it = cal[idx];
  const href = (i) => (i.tipo === 'descanso' ? `#/semana/d/${i.lunes}` : `#/semana/${i.bloque.numero}/${i.semana.id}`);
  const nav = `<div class="nav-sem">
    ${idx > 0 ? `<a class="icb" href="${href(cal[idx - 1])}">${ic('caret-left')}</a>` : '<span class="icb off"></span>'}
    <div class="c"><h1>${it.tipo === 'descanso' ? 'Descanso' : `Semana ${it.semana.n}`}</h1><div class="mut">${fmtRango(it.lunes, addDays(it.lunes, 6))}</div></div>
    ${idx < cal.length - 1 ? `<a class="icb" href="${href(cal[idx + 1])}">${ic('caret-right')}</a>` : '<span class="icb off"></span>'}
  </div>`;
  if (it.tipo === 'descanso') return { sub: 'Descanso', html: nav + '<section class="card vacio-card"><div class="mut">Semana de descanso</div></section>' };

  const { bloque: b, semana: w } = it;
  const peso = s.peso.find((p) => p.fecha === w.lunes);
  let h = nav;
  if (peso) h += `<div class="mut sm centro">Peso ${fmtNum(peso.kg, 1)} kg</div>`;
  h += filasSesiones(s, b, w);

  const ws = semanasDe(s, b);
  const i = ws.findIndex((x) => x.id === w.id);
  const posteriorConDatos = ws.slice(i + 1).some((x) => DIAS.some((d) => conDatos(s.registros[regKey(b.numero, x.id, d)])));
  const repetida = ws.filter((x) => x.n === w.n).length > 1 && ws.findIndex((x) => x.n === w.n) !== i;
  const conDatosEsta = DIAS.some((d) => conDatos(s.registros[regKey(b.numero, w.id, d)]));
  h += '<div class="acciones">';
  if (!posteriorConDatos) h += `<button class="btn ghost" data-a="repetirSemana" data-b="${b.numero}" data-w="${w.id}">${ic('arrows-clockwise')} Repetir semana ${w.n}</button>`;
  if (repetida && !conDatosEsta) h += `<button class="btn ghost" data-a="quitarSemana" data-b="${b.numero}" data-w="${w.id}">${ic('trash')} Quitar esta semana</button>`;
  h += '</div>';
  return { sub: `Bloque ${b.numero} · ${FASES[b.fase] || b.fase}`, html: h };
}

Object.assign(acciones, {
  repetirSemana(el) {
    const s = getState();
    const b = bloqueN(s, +el.dataset.b);
    const i = b.semanas.findIndex((x) => x.id === +el.dataset.w);
    const w = b.semanas[i];
    if (!confirm(`¿Repetir la semana ${w.n}? El resto del bloque se retrasa una semana.`)) return;
    const id = Math.max(...b.semanas.map((x) => x.id)) + 1;
    b.semanas.splice(i + 1, 0, { id, n: w.n });
    guardar();
    location.hash = `#/semana/${b.numero}/${id}`;
  },
  quitarSemana(el) {
    const s = getState();
    const b = bloqueN(s, +el.dataset.b);
    const id = +el.dataset.w;
    if (!confirm('¿Quitar esta semana?')) return;
    for (const d of DIAS) delete s.registros[regKey(b.numero, id, d)];
    b.semanas = b.semanas.filter((x) => x.id !== id);
    guardar();
    location.hash = '#/semana';
  },
});

/* ---------- Bloque ---------- */

function celda(s, b, w, prog) {
  const id = prog.ejercicioId;
  const d = diaDe(b, id);
  if (!d) return '<td class="mut">—</td>';
  const { reg, items, test } = sesion(s, b, w, d);
  const it = items.find((x) => x.def.id === id);
  if (!it) return `<td class="mut">${test ? 'test' : '—'}</td>`;
  const { p, def } = it;
  const ej = reg?.ejercicios?.[id];
  let plan = '', real = '';
  if (prog.tipo === 'carga') {
    plan = `${p.series}×${p.reps}<br>${p.kg != null ? fmtKg(p.kg, def) : '—'}`;
    if (tieneSeries(ej)) real = `<span class="${cumplido(ej) ? 'ok' : 'ko'}">${fmtKg(kgRegistrado(ej), def)} ${ic(cumplido(ej) ? 'check' : 'x')}</span>`;
  } else if (prog.tipo === 'reps') {
    plan = `${p.series}×${p.reps}`;
    if (tieneSeries(ej)) {
      const tot = ej.series.filter((x) => x?.ok).reduce((a, x) => a + (x.reps || 0), 0);
      real = `<span class="${cumplido(ej) ? 'ok' : 'ko'}">${tot} reps ${ic(cumplido(ej) ? 'check' : 'x')}</span>`;
    }
  } else {
    plan = `${p.salidas}+${p.cronos}`;
    const cr = (ej?.cronos || []).filter((v) => v != null);
    if (cr.length) real = `<span class="ok">${fmtNum(Math.min(...cr), 2)} s</span>`;
  }
  return `<td><div class="plan">${plan}</div>${real ? `<div class="real">${real}</div>` : ''}</td>`;
}

export function vistaBloque(n) {
  const s = getState();
  const b = n != null ? bloqueN(s, +n) : (localizar(s, todayISO())?.bloque || ultimoBloque(s));
  if (!b) return { sub: '', html: '<div class="vacio">No existe</div>' };
  const i = s.bloques.indexOf(b);
  const ws = semanasDe(s, b);
  const prev = s.tests.find((t) => t.bloque === b.numero - 1);
  const tst = s.tests.find((t) => t.bloque === b.numero);
  const fmtT = (t) => (t ? `Máx ${t.dominadasMax ?? '—'} · 3RM ${t.rm3LastradaKg != null ? '+' + fmtNum(t.rm3LastradaKg) : '—'} · Cuerda ${t.cuerdaCortaSeg != null ? fmtNum(t.cuerdaCortaSeg, 2) + ' s' : '—'}` : '—');

  let h = `<div class="nav-sem">
    ${i > 0 ? `<a class="icb" href="#/bloque/${s.bloques[i - 1].numero}">${ic('caret-left')}</a>` : '<span class="icb off"></span>'}
    <div class="c"><h1>Bloque ${b.numero}</h1><div class="mut">${FASES[b.fase] || b.fase} · ${fmtRango(ws[0].lunes, addDays(ws[ws.length - 1].lunes, 6))}</div></div>
    ${i < s.bloques.length - 1 ? `<a class="icb" href="#/bloque/${s.bloques[i + 1].numero}">${ic('caret-right')}</a>` : '<span class="icb off"></span>'}
  </div>`;
  h += `<div class="card tests-res"><div><span class="mut sm">Test bloque ${b.numero - 1}</span><div>${fmtT(prev)}</div></div>
    <div><span class="mut sm">Test bloque ${b.numero}</span><div>${fmtT(tst)}</div></div></div>`;
  const cnt = {};
  h += `<div class="tabla-w"><table class="tabla"><thead><tr><th></th>${ws.map((w) => {
    cnt[w.n] = (cnt[w.n] || 0) + 1;
    return `<th><a href="#/semana/${b.numero}/${w.id}">S${w.n}${cnt[w.n] > 1 ? '′' : ''}</a></th>`;
  }).join('')}</tr></thead><tbody>`;
  for (const prog of b.progresion) {
    const def = defDe(b, prog.ejercicioId);
    if (!def) continue;
    h += `<tr><th>${esc(def.nombre)}<span class="mut"> ${diaDe(b, def.id)}</span></th>${ws.map((w) => celda(s, b, w, prog)).join('')}</tr>`;
  }
  h += '</tbody></table></div>';
  if (b === ultimoBloque(s)) h += `<div class="acciones"><a class="btn ghost" href="#/editor/${b.numero}">${ic('pencil-simple')} Editar plantilla</a></div>`;
  return { sub: `Bloque ${b.numero}`, html: h, ancho: true };
}

/* ---------- Progreso ---------- */

function tarjeta(titulo, ultimo, chart) {
  return `<section class="card graf"><div class="graf-h"><span>${titulo}</span><b>${ultimo ?? ''}</b></div>${chart}</section>`;
}

export function vistaProgreso() {
  const s = getState();
  const kgSerie = (id) => historial(s, id).filter((x) => tieneSeries(x.ej)).map((x) => ({ x: x.fecha, y: kgRegistrado(x.ej), et: `${fmtFecha(x.fecha)} · B${x.bloque} S${x.semana}` })).filter((p) => p.y != null);
  const ult = (pts, f) => (pts.length ? f(pts[pts.length - 1].y) : '');
  let h = '<div class="graf-grid">';

  const lastre = kgSerie('dominada-lastrada');
  h += tarjeta('Dominada lastrada', ult(lastre, (v) => `+${fmtNum(v)} kg`), lineChart([{ pts: lastre }], { dec: 1, sufijo: ' kg' }));

  const vol = historial(s, 'dominadas-volumen').filter((x) => tieneSeries(x.ej))
    .map((x) => ({ x: x.fecha, y: x.ej.series.filter((z) => z?.ok).reduce((a, z) => a + (z.reps || 0), 0), et: `${fmtFecha(x.fecha)} · B${x.bloque} S${x.semana}` }));
  h += tarjeta('Dominadas sin lastre · reps totales', ult(vol, (v) => `${v}`), lineChart([{ pts: vol }], { dec: 0, sufijo: ' reps' }));

  const todos = [], mejores = [];
  for (const id of ['cuerda-corta-L', 'cuerda-corta-X']) {
    for (const x of historial(s, id)) {
      const cr = (x.ej.cronos || []).filter((v) => v != null);
      if (!cr.length) continue;
      cr.forEach((v) => todos.push({ x: x.fecha, y: v }));
      mejores.push({ x: x.fecha, y: Math.min(...cr), et: `${fmtFecha(x.fecha)} · mejor` });
    }
  }
  for (const reg of Object.values(s.registros)) {
    const cr = (reg.tests?.cronos || []).filter((v) => v != null);
    if (!cr.length) continue;
    cr.forEach((v) => todos.push({ x: reg.fecha, y: v }));
    mejores.push({ x: reg.fecha, y: Math.min(...cr), et: `${fmtFecha(reg.fecha)} · test` });
  }
  mejores.sort((a, b) => (a.x < b.x ? -1 : 1));
  h += tarjeta('Cuerda corta', ult(mejores, (v) => `${fmtNum(v, 2)} s`),
    lineChart([{ pts: todos, tipo: 'puntos', tono: 'mut' }, { pts: mejores }], { dec: 2, sufijo: ' s', invertir: true })
    + '<div class="leyenda-g"><span><i class="dot mut"></i>Cronos</span><span><i class="dot acc"></i>Mejor de la sesión</span></div>');

  const tp = (campo) => s.tests.filter((t) => t[campo] != null).map((t) => ({ x: t.fecha, y: t[campo], et: `Bloque ${t.bloque}` }));
  const tMax = tp('dominadasMax'), tRm = tp('rm3LastradaKg'), tCu = tp('cuerdaCortaSeg');
  h += tarjeta('Test · dominadas máximas', ult(tMax, (v) => `${v}`), lineChart([{ pts: tMax }], { dec: 0, sufijo: ' reps' }));
  h += tarjeta('Test · 3RM lastrada', ult(tRm, (v) => `+${fmtNum(v)} kg`), lineChart([{ pts: tRm }], { dec: 1, sufijo: ' kg' }));
  h += tarjeta('Test · cuerda corta', ult(tCu, (v) => `${fmtNum(v, 2)} s`), lineChart([{ pts: tCu }], { dec: 2, sufijo: ' s', invertir: true }));

  for (const [id, nom] of [['sentadilla', 'Sentadilla'], ['press-banca', 'Press banca'], ['tirones-salida', 'Tirones de salida']]) {
    const pts = kgSerie(id);
    h += tarjeta(nom, ult(pts, (v) => `${fmtNum(v)} kg`), lineChart([{ pts }], { dec: 1, sufijo: ' kg' }));
  }
  const peso = s.peso.map((p) => ({ x: p.fecha, y: p.kg }));
  h += tarjeta('Peso corporal', ult(peso, (v) => `${fmtNum(v, 1)} kg`), lineChart([{ pts: peso }], { dec: 1, sufijo: ' kg' }));
  return { sub: 'Progreso', html: h + '</div>', ancho: true };
}
