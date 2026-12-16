import { getState, guardar } from './store.js';
import {
  DIA_NOMBRE, regKey, bloqueN, semanasDe, sesion, estadoSesion, ejHecho, fechaPlan, conDatos,
  ultimoEj, vueltasCircuito, sincronizarTests, ultimoTest,
} from './engine.js';
import { todayISO, addDays, fmtFecha, fmtNum, parseNum, esc } from './util.js';
import { acciones, cambios, ui, ic, stepper, chk, pill, fmtKg } from './ui.js';

let ctx = null; // { bn, wid, d }
let rerender = () => {};
export const setRerender = (fn) => { rerender = fn; };

const CAMPOS = {
  series_reps_carga: ['kg', 'reps'],
  series_por_lado_alterno: ['kg', 'reps'],
  series_reps_cada_lado: ['kg', 'reps'],
  series_reps: ['reps'],
  superserie: ['kg', 'reps', 'kgB', 'repsB'],
  isometrico: ['segundos'],
};
const PASO = { kg: 2.5, kgB: 2.5, reps: 1, repsB: 1, segundos: 5 };
const ETQ = { kg: 'kg', kgB: 'kg', reps: 'reps', repsB: 'reps', segundos: 's' };

function refs() {
  const s = getState();
  const b = bloqueN(s, ctx.bn);
  const w = semanasDe(s, b).find((x) => x.id === ctx.wid);
  return { s, b, w, d: ctx.d };
}

function getReg() {
  const { s, b, w, d } = refs();
  const k = regKey(b.numero, w.id, d);
  const hoy = todayISO();
  const enSemana = hoy >= w.lunes && hoy <= addDays(w.lunes, 6);
  let reg = s.registros[k];
  if (!reg) {
    reg = s.registros[k] = {
      bloque: b.numero, semanaId: w.id, semana: w.n, dia: d,
      fecha: enSemana ? hoy : fechaPlan(w, d), saltada: false, calentamiento: [], ejercicios: {},
    };
  } else if (!conDatos(reg) && enSemana) reg.fecha = hoy;
  const { items } = sesion(s, b, w, d);
  for (const { def, p } of items) reg.ejercicios[def.id] ??= { obj: p };
  return reg;
}

function item(exId) {
  const { s, b, w, d } = refs();
  return sesion(s, b, w, d).items.find((i) => i.def.id === exId);
}

/** Valor por defecto de un campo de serie (lo que se ve si no se ha tocado). */
function prefill(s, def, p, fecha) {
  const last = def.rol === 'fijo' ? null : ultimoEj(s, def.id, fecha);
  const ls = last?.series || [];
  const reps = Array.isArray(p.reps) ? p.reps : [p.reps, null];
  return (i, campo) => {
    const lv = (ls[i] ?? ls[ls.length - 1])?.[campo] ?? null;
    switch (campo) {
      case 'kg': return p.kg ?? lv;
      case 'reps': return reps[0] ?? lv;
      case 'repsB': return reps[1] ?? lv;
      case 'kgB': return lv;
      case 'segundos': return p.segundos ?? lv;
      default: return null;
    }
  };
}

function valor(ej, i, campo, pre) {
  const v = ej?.series?.[i]?.[campo];
  if (v !== undefined && v !== null) return v;
  if (campo === 'kg' || campo === 'kgB') {
    for (let j = i - 1; j >= 0; j--) { const pv = ej?.series?.[j]?.[campo]; if (pv != null) return pv; }
  }
  return pre(i, campo);
}

function resumen(def, p, s) {
  const out = [];
  switch (def.formato) {
    case 'cuerda': out.push(`${p.salidas} salidas${p.cronos ? ` + ${p.cronos} cronos` : ''}`); break;
    case 'circuito': if (p.semana4) out.push('1 vuelta menos'); break;
    case 'bloque_libre': break;
    case 'superserie': out.push(`${p.series}×(${(p.reps || []).join('+')})`); break;
    case 'isometrico': out.push(`${p.series}×${p.segundos ?? '?'}"`); break;
    default:
      out.push(`${p.series}×${p.reps ?? '?'}${def.formato === 'series_reps_cada_lado' ? ' c/l' : ''}`);
      if (p.kg != null) out.push(fmtKg(p.kg, def));
      else if (def.rol === 'fijo' && def.formato !== 'series_reps') out.push('kg a elegir');
  }
  if (def.descanso) out.push(def.descanso);
  return out.filter(Boolean).join(' · ');
}

/* ---------- Render ---------- */

export function renderSesion(bn, wid, d, { planDistinto = true } = {}) {
  ctx = { bn, wid, d };
  const { s, b, w } = refs();
  const { reg, test, items } = sesion(s, b, w, d);
  const est = estadoSesion(s, b, w, d);
  const fecha = reg?.fecha || fechaPlan(w, d);
  const plan = fechaPlan(w, d);
  let h = `<div class="ses-head">
    <div><h1>${DIA_NOMBRE[d]}</h1>
    <div class="mut">B${b.numero} · S${w.n} · ${fmtFecha(fecha, true)}${planDistinto && fecha !== plan ? ` <span class="dim">(plan ${fmtFecha(plan, true)})</span>` : ''}</div></div>
    ${pill(est)}</div>`;

  if (d === 'L') h += renderPeso(s, w);
  h += renderCalentamiento(s, reg);
  if (test) h += renderTests(s, reg);
  for (const it of items) h += renderEj(s, reg, it, fecha);
  h += renderPie(reg);
  return h;
}

function renderPeso(s, w) {
  const e = s.peso.find((p) => p.fecha === w.lunes);
  const ult = e ? e.kg : s.peso.length ? s.peso[s.peso.length - 1].kg : null;
  return `<section class="card fila peso ${e ? 'done' : ''}">
    <span class="lbl">Peso</span>
    ${stepper({ a: 'pasoPeso', c: 'pesoIn', val: ult, dec: 1 })}
    ${chk(!!e, 'pesoOk')}
  </section>`;
}

function renderCalentamiento(s, reg) {
  const marc = reg?.calentamiento || [];
  const n = s.calentamiento.filter((_, i) => marc[i]).length;
  const todo = n === s.calentamiento.length;
  const abierto = ui.calAbierto ?? !todo;
  let h = `<section class="card ej ${todo ? 'done' : ''} ${abierto ? '' : 'min'}">
    <header class="ej-h"><button class="ej-t" data-a="calToggle"><span class="ej-n">Calentamiento</span><span class="ej-r">${n}/${s.calentamiento.length}</span></button>
    ${chk(todo, 'calTodo')}</header>`;
  if (abierto) {
    h += '<div class="ej-b">';
    s.calentamiento.forEach((t, i) => {
      h += `<button class="li ${marc[i] ? 'on' : ''}" data-a="cal" data-i="${i}">${ic(marc[i] ? 'check-square' : 'square')}<span>${esc(t)}</span></button>`;
    });
    h += '</div>';
  }
  return h + '</section>';
}

function renderTests(s, reg) {
  const t = reg?.tests || {};
  const cr = t.cronos || [];
  const mejor = cr.filter((v) => v != null);
  const rm = t.rm3?.kg ?? ultimoTest(s, 'rm3LastradaKg');
  const mx = t.max?.reps ?? ultimoTest(s, 'dominadasMax');
  return `<section class="card test ${mejor.length ? 'done' : ''}">
      <div class="test-h"><span class="tn">1</span><div><b>Cronos cuerda corta</b><div class="mut sm">2 intentos · 5' entre ellos · se guarda el mejor</div></div></div>
      <div class="cronos">${[0, 1].map((i) => `<label class="crono"><input type="text" inputmode="decimal" value="${esc(fmtNum(cr[i], 2))}" data-c="testCrono" data-i="${i}"><span>s</span></label>`).join('')}
      ${mejor.length ? `<span class="mejor">${ic('trophy')} ${fmtNum(Math.min(...mejor), 2)} s</span>` : ''}</div>
    </section>
    <section class="card test ${t.rm3?.ok ? 'done' : ''}">
      <div class="test-h"><span class="tn">2</span><div><b>3RM dominada lastrada</b><div class="mut sm">+5 kg y luego +2,5 · 3' entre intentos · máx. 5 intentos</div></div></div>
      <div class="fila">${stepper({ a: 'pasoTest', c: 'testIn', val: rm, attrs: 'data-f="rm3"' })}<span class="mut">kg lastre</span>${chk(!!t.rm3?.ok, 'testOk', 'data-f="rm3"')}</div>
    </section>
    <div class="sep">${ic('hourglass')} 10' de descanso</div>
    <section class="card test ${t.max?.ok ? 'done' : ''}">
      <div class="test-h"><span class="tn">3</span><div><b>Dominadas máximas</b><div class="mut sm">1 serie estricta, al pecho, sin lastre</div></div></div>
      <div class="fila">${stepper({ a: 'pasoTest', c: 'testIn', val: mx, attrs: 'data-f="max"' })}<span class="mut">reps</span>${chk(!!t.max?.ok, 'testOk', 'data-f="max"')}</div>
    </section>`;
}

function renderEj(s, reg, { def, p }, fecha) {
  const ej = reg?.ejercicios?.[def.id];
  const done = ejHecho(ej, def, p);
  const min = done && !ui.abiertos.has(def.id);
  const at = `data-ex="${esc(def.id)}"`;
  let h = `<section class="card ej ${done ? 'done' : ''} ${min ? 'min' : ''} ${def.rol === 'fijo' ? 'fijo' : ''}">
    <header class="ej-h"><button class="ej-t" data-a="toggleEj" ${at}>
      <span class="ej-n">${esc(def.nombre)}</span><span class="ej-r">${esc(resumen(def, p, s))}</span></button>
      ${chk(done, 'hecho', at)}</header>`;
  if (min) return h + '</section>';
  h += '<div class="ej-b">';
  if (def.notas) h += `<div class="nota">${esc(def.notas)}</div>`;
  const f = def.formato;
  if (CAMPOS[f]) h += renderSeries(s, def, p, ej, fecha, at);
  else if (f === 'cuerda') h += renderCuerda(p, ej, at);
  else if (f === 'circuito') h += renderCircuito(s, p, ej, fecha, at);
  if (def.rol === 'fijo' && f === 'series_reps_carga') {
    h += `<div class="rir"><span class="mut sm">RIR</span>${[0, 1, 2, 3].map((v) =>
      `<button class="chip sm ${ej?.rir === v ? 'on' : ''}" data-a="rir" data-v="${v}" ${at}>${v === 3 ? '3+' : v}</button>`).join('')}</div>`;
  }
  if (ej?.notas || ui.notas.has(def.id)) {
    h += `<textarea class="nota-in" rows="2" placeholder="Notas" data-c="notaEj" ${at}>${esc(ej?.notas || '')}</textarea>`;
  } else {
    h += `<button class="lnk" data-a="nota" ${at}>${ic('note-pencil')} Nota</button>`;
  }
  return h + '</div></section>';
}

function renderSeries(s, def, p, ej, fecha, at) {
  const campos = CAMPOS[def.formato];
  const pre = prefill(s, def, p, fecha);
  const n = p.series || 0;
  const sup = def.formato === 'superserie';
  const partes = sup ? def.nombre.split(' + ') : null;
  let h = '';
  if (sup && partes.length === 2) h += `<div class="mut sm leyenda">1ª: ${esc(partes[0])} · 2ª: ${esc(partes[1])}</div>`;
  const cab = sup ? ['kg', 'reps'] : campos;
  h += `<div class="srow sh"><span></span><div class="sf">${cab.map((c) => `<span>${ETQ[c]}${def.formato === 'series_reps_cada_lado' && c === 'reps' ? ' c/l' : ''}</span>`).join('')}</div><span></span></div>`;
  for (let i = 0; i < n; i++) {
    const se = ej?.series?.[i];
    const ia = `${at} data-i="${i}"`;
    const st = (c) => stepper({ a: 'paso', c: 'serieIn', val: valor(ej, i, c, pre), attrs: `${ia} data-f="${c}"` });
    const etq = def.formato === 'series_por_lado_alterno' ? (i % 2 === 0 ? 'I' : 'D') : i + 1;
    const fallo = se?.ok && typeof p.reps === 'number' && (se.reps ?? 0) < p.reps;
    h += `<div class="srow ${se?.ok ? 'ok' : ''} ${fallo ? 'fallo' : ''}"><span class="sn">${etq}</span>`;
    if (sup) h += `<div class="sf dos"><div class="sub">${st('kg')}${st('reps')}</div><div class="sub">${st('kgB')}${st('repsB')}</div></div>`;
    else h += `<div class="sf">${campos.map(st).join('')}</div>`;
    h += `${chk(!!se?.ok, 'serie', ia)}</div>`;
  }
  return h;
}

function renderCuerda(p, ej, at) {
  let h = '';
  if (p.salidas) {
    h += `<div class="fila wrap"><span class="lbl">Salidas</span>${Array.from({ length: p.salidas }, (_, i) =>
      `<button class="chip ${ej?.salidas?.[i] ? 'on' : ''}" data-a="salida" ${at} data-i="${i}">${i + 1}</button>`).join('')}</div>`;
  }
  if (p.cronos) {
    const cr = ej?.cronos || [];
    const v = cr.filter((x) => x != null);
    h += `<div class="cronos">${Array.from({ length: p.cronos }, (_, i) =>
      `<label class="crono"><input type="text" inputmode="decimal" value="${esc(fmtNum(cr[i], 2))}" data-c="crono" ${at} data-i="${i}"><span>s</span></label>`).join('')}
      ${v.length ? `<span class="mejor">${ic('trophy')} ${fmtNum(Math.min(...v), 2)} s</span>` : ''}</div>`;
  }
  return h;
}

function renderCircuito(s, p, ej, fecha, at) {
  const c = ej?.circuito || {};
  const sel = s.catalogoCircuitos.find((x) => x.id === c.id);
  let h = `<div class="fila wrap">${s.catalogoCircuitos.map((x) =>
    `<button class="chip circ ${x.id === c.id ? 'on' : ''}" data-a="circ" ${at} data-v="${x.id}">${x.id}</button>`).join('')}</div>`;
  if (sel) {
    const v = vueltasCircuito(sel, p);
    h += `<div class="estaciones"><div class="mut sm">×${v} vueltas</div><ol>${sel.estaciones.map((e) => `<li>${esc(e)}</li>`).join('')}</ol></div>`;
    h += `<div class="fila"><span class="lbl">Vueltas</span>${stepper({ a: 'pasoCirc', c: 'circVueltas', val: c.vueltas ?? v, w: 'corto', attrs: at })}</div>
      <div class="fila"><span class="lbl">Tiempo</span><input class="txt" type="text" inputmode="numeric" placeholder="mm:ss" value="${esc(c.tiempo || '')}" data-c="circTiempo" ${at}></div>`;
  } else {
    const ult = ultimoEj(s, 'circuito-X', fecha)?.circuito?.id;
    if (ult) h += `<div class="mut sm">Último: ${ult}</div>`;
  }
  return h;
}

function renderPie(reg) {
  return `<section class="card pie">
    <div class="fila"><span class="lbl">Sensación</span>${[1, 2, 3, 4, 5].map((v) =>
      `<button class="chip ${reg?.sensacion === v ? 'on' : ''}" data-a="sens" data-v="${v}">${v}</button>`).join('')}</div>
    <textarea rows="3" placeholder="Notas de la sesión" data-c="notasSes">${esc(reg?.notas || '')}</textarea>
    <button class="btn ${reg?.saltada ? '' : 'ghost'}" data-a="saltada">${ic(reg?.saltada ? 'arrow-counter-clockwise' : 'prohibit')} ${reg?.saltada ? 'Quitar saltada' : 'Marcar como saltada'}</button>
  </section>`;
}

/* ---------- Acciones ---------- */

const hecho = () => { guardar(); rerender(); };
const exDe = (el) => el.dataset.ex;

function escribirSerie(ej, def, p, i, ok) {
  const { s } = refs();
  const pre = prefill(s, def, p, getReg().fecha);
  const vals = {};
  for (const c of CAMPOS[def.formato]) vals[c] = valor(ej, i, c, pre);
  ej.series ??= [];
  ej.series[i] = { ...(ej.series[i] || {}), ...vals, ok };
  if (def.formato === 'series_por_lado_alterno') ej.series[i].lado = i % 2 === 0 ? 'I' : 'D';
}

Object.assign(acciones, {
  toggleEj(el) {
    const id = exDe(el);
    if (ui.abiertos.has(id)) ui.abiertos.delete(id); else ui.abiertos.add(id);
    rerender();
  },
  nota(el) { ui.notas.add(exDe(el)); rerender(); },
  calToggle() {
    const { s } = refs();
    const reg = getState().registros[regKey(ctx.bn, ctx.wid, ctx.d)];
    const todo = s.calentamiento.every((_, i) => reg?.calentamiento?.[i]);
    ui.calAbierto = !(ui.calAbierto ?? !todo);
    rerender();
  },
  cal(el) {
    const reg = getReg();
    const i = +el.dataset.i;
    reg.calentamiento[i] = !reg.calentamiento[i];
    ui.calAbierto = null;
    hecho();
  },
  calTodo() {
    const { s } = refs();
    const reg = getReg();
    const todo = s.calentamiento.every((_, i) => reg.calentamiento[i]);
    reg.calentamiento = s.calentamiento.map(() => !todo);
    ui.calAbierto = null;
    hecho();
  },
  paso(el) {
    const { def, p } = item(exDe(el));
    const reg = getReg();
    const ej = reg.ejercicios[def.id];
    const i = +el.dataset.i, f = el.dataset.f;
    const { s } = refs();
    const cur = valor(ej, i, f, prefill(s, def, p, reg.fecha)) ?? 0;
    ej.series ??= [];
    ej.series[i] = { ...(ej.series[i] || {}), [f]: Math.max(0, Math.round((cur + PASO[f] * +el.dataset.d) * 100) / 100) };
    hecho();
  },
  serie(el) {
    const { def, p } = item(exDe(el));
    const ej = getReg().ejercicios[def.id];
    const i = +el.dataset.i;
    escribirSerie(ej, def, p, i, !ej.series?.[i]?.ok);
    if (!ejHecho(ej, def, p)) ej.hecho = false;
    hecho();
  },
  hecho(el) {
    const { def, p } = item(exDe(el));
    const ej = getReg().ejercicios[def.id];
    const on = !ejHecho(ej, def, p);
    if (CAMPOS[def.formato]) for (let i = 0; i < (p.series || 0); i++) escribirSerie(ej, def, p, i, on);
    if (def.formato === 'cuerda' && !on) ej.salidas = [];
    ej.hecho = on;
    if (on) ui.abiertos.delete(def.id);
    hecho();
  },
  rir(el) {
    const ej = getReg().ejercicios[exDe(el)];
    const v = +el.dataset.v;
    ej.rir = ej.rir === v ? undefined : v;
    hecho();
  },
  salida(el) {
    const ej = getReg().ejercicios[exDe(el)];
    const i = +el.dataset.i;
    ej.salidas ??= [];
    ej.salidas[i] = !ej.salidas[i];
    hecho();
  },
  circ(el) {
    const it = item(exDe(el));
    const ej = getReg().ejercicios[it.def.id];
    const id = +el.dataset.v;
    ej.circuito = ej.circuito?.id === id ? {} : { ...(ej.circuito || {}), id, vueltas: undefined };
    hecho();
  },
  pasoCirc(el) {
    const { s } = refs();
    const it = item(exDe(el));
    const ej = getReg().ejercicios[it.def.id];
    const sel = s.catalogoCircuitos.find((x) => x.id === ej.circuito?.id);
    const cur = ej.circuito.vueltas ?? vueltasCircuito(sel, it.p) ?? 0;
    ej.circuito.vueltas = Math.max(0, cur + +el.dataset.d);
    hecho();
  },
  sens(el) {
    const reg = getReg();
    const v = +el.dataset.v;
    reg.sensacion = reg.sensacion === v ? undefined : v;
    hecho();
  },
  saltada() {
    const reg = getReg();
    reg.saltada = !reg.saltada;
    hecho();
  },
  pasoPeso(el) {
    const { s, w } = refs();
    let e = s.peso.find((p) => p.fecha === w.lunes);
    const base = e?.kg ?? (s.peso.length ? s.peso[s.peso.length - 1].kg : 70);
    const kg = Math.round((base + 0.1 * +el.dataset.d) * 10) / 10;
    if (!e) { e = { fecha: w.lunes, kg }; s.peso.push(e); s.peso.sort((a, c) => (a.fecha < c.fecha ? -1 : 1)); } else e.kg = kg;
    hecho();
  },
  pesoOk() {
    const { s, w } = refs();
    const i = s.peso.findIndex((p) => p.fecha === w.lunes);
    if (i >= 0) s.peso.splice(i, 1);
    else if (s.peso.length) { s.peso.push({ fecha: w.lunes, kg: s.peso[s.peso.length - 1].kg }); s.peso.sort((a, c) => (a.fecha < c.fecha ? -1 : 1)); }
    hecho();
  },
  pasoTest(el) {
    const { s, b } = refs();
    const reg = getReg();
    reg.tests ??= {};
    const f = el.dataset.f;
    if (f === 'rm3') {
      const cur = reg.tests.rm3?.kg ?? ultimoTest(s, 'rm3LastradaKg') ?? 0;
      reg.tests.rm3 = { ...(reg.tests.rm3 || {}), kg: Math.max(0, cur + 2.5 * +el.dataset.d) };
    } else {
      const cur = reg.tests.max?.reps ?? ultimoTest(s, 'dominadasMax') ?? 0;
      reg.tests.max = { ...(reg.tests.max || {}), reps: Math.max(0, cur + +el.dataset.d) };
    }
    sincronizarTests(s, b, reg);
    hecho();
  },
  testOk(el) {
    const { s, b } = refs();
    const reg = getReg();
    reg.tests ??= {};
    const f = el.dataset.f;
    if (f === 'rm3') reg.tests.rm3 = { kg: reg.tests.rm3?.kg ?? ultimoTest(s, 'rm3LastradaKg'), ok: !reg.tests.rm3?.ok };
    else reg.tests.max = { reps: reg.tests.max?.reps ?? ultimoTest(s, 'dominadasMax'), ok: !reg.tests.max?.ok };
    sincronizarTests(s, b, reg);
    hecho();
  },
});

Object.assign(cambios, {
  serieIn(el) {
    const { def } = item(exDe(el));
    const ej = getReg().ejercicios[def.id];
    const i = +el.dataset.i;
    ej.series ??= [];
    ej.series[i] = { ...(ej.series[i] || {}), [el.dataset.f]: parseNum(el.value) };
    guardar();
  },
  crono(el) {
    const ej = getReg().ejercicios[exDe(el)];
    ej.cronos ??= [];
    ej.cronos[+el.dataset.i] = parseNum(el.value);
    guardar();
  },
  testCrono(el) {
    const { s, b } = refs();
    const reg = getReg();
    reg.tests ??= {};
    reg.tests.cronos ??= [];
    reg.tests.cronos[+el.dataset.i] = parseNum(el.value);
    sincronizarTests(s, b, reg);
    guardar();
  },
  testIn(el) {
    const { s, b } = refs();
    const reg = getReg();
    reg.tests ??= {};
    const v = parseNum(el.value);
    if (el.dataset.f === 'rm3') reg.tests.rm3 = { ...(reg.tests.rm3 || {}), kg: v };
    else reg.tests.max = { ...(reg.tests.max || {}), reps: v };
    sincronizarTests(s, b, reg);
    guardar();
  },
  pesoIn(el) {
    const { s, w } = refs();
    const kg = parseNum(el.value);
    const i = s.peso.findIndex((p) => p.fecha === w.lunes);
    if (kg == null) { if (i >= 0) s.peso.splice(i, 1); }
    else if (i >= 0) s.peso[i].kg = kg;
    else { s.peso.push({ fecha: w.lunes, kg }); s.peso.sort((a, c) => (a.fecha < c.fecha ? -1 : 1)); }
    guardar();
  },
  circVueltas(el) {
    const it = item(exDe(el));
    const ej = getReg().ejercicios[it.def.id];
    ej.circuito = { ...(ej.circuito || {}), vueltas: parseNum(el.value) };
    guardar();
  },
  circTiempo(el) {
    const it = item(exDe(el));
    const ej = getReg().ejercicios[it.def.id];
    ej.circuito = { ...(ej.circuito || {}), tiempo: el.value.trim() };
    guardar();
  },
  notaEj(el) {
    getReg().ejercicios[exDe(el)].notas = el.value.trim() || undefined;
    guardar();
  },
  notasSes(el) {
    getReg().notas = el.value.trim() || undefined;
    guardar();
  },
});
