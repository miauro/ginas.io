import { getState, guardar, reemplazar, validar } from './store.js';
import { DIAS, DIA_NOMBRE, FASES, ultimoBloque, bloqueN, semanasDe, borradorSiguiente, conDatos, regKey, localizar } from './engine.js';
import { todayISO, mondayOf, addDays, fmtFecha, fmtRango, fmtNum, parseNum, esc, clone } from './util.js';
import { acciones, cambios, ui, ic } from './ui.js';
import * as gist from './gist.js';

let rerender = () => {};
export const setRerenderAjustes = (fn) => { rerender = fn; };

/* ---------- Ajustes ---------- */

function seccionSync() {
  const c = gist.cfg();
  const e = gist.getEstado();
  if (!c.token) {
    return `<section class="card"><h2>${ic('cloud')} Sincronización</h2>
      <div class="mut sm">Token de GitHub (classic) con permiso <b>gist</b>.</div>
      <div class="fila"><input class="txt" type="password" id="gist-token" placeholder="ghp_…" autocomplete="off"><button class="btn pri" data-a="gistConectar">Conectar</button></div>
      ${e.e === 'error' ? `<div class="ko sm">${esc(e.msg)}</div>` : ''}</section>`;
  }
  const txt = { ok: `Sincronizado${e.t ? ' ' + e.t.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''}`, pendiente: 'Pendiente de subir', sync: 'Sincronizando…', error: `Error: ${e.msg || ''}`, off: '' }[e.e];
  return `<section class="card"><h2>${ic('cloud-check')} Sincronización</h2>
    <div class="fila"><span class="${e.e === 'error' ? 'ko' : 'mut'}">${esc(txt)}</span></div>
    <div class="fila par"><button class="btn ghost" data-a="gistSync">${ic('arrows-clockwise')} Sincronizar</button><button class="btn ghost" data-a="gistDesconectar">Desconectar</button></div></section>`;
}

export function vistaAjustes() {
  const s = getState();
  const ub = ultimoBloque(s);
  let h = seccionSync();

  h += `<section class="card"><h2>${ic('stack')} Bloques</h2>
    <a class="btn ghost" href="#/editor/${ub.numero}">${ic('pencil-simple')} Editar plantilla del bloque ${ub.numero}</a>
    <a class="btn ghost" href="#/editor/nuevo">${ic('plus')} Crear bloque ${ub.numero + 1}</a></section>`;

  h += `<section class="card"><h2>${ic('bed')} Semanas de descanso</h2>
    ${s.descansos.map((l) => `<div class="fila"><span>${fmtRango(l, addDays(l, 6))}</span><button class="icb" data-a="quitarDescanso" data-v="${l}">${ic('trash')}</button></div>`).join('')}
    <div class="fila"><input class="txt" type="date" id="descanso-fecha" value="${addDays(mondayOf(todayISO()), 7)}"><button class="btn ghost" data-a="addDescanso">Añadir</button></div></section>`;

  h += `<section class="card"><h2>${ic('shuffle')} Circuitos</h2>`;
  s.catalogoCircuitos.forEach((c, i) => {
    h += `<div class="circ-ed"><div class="fila"><b>${c.id}</b><label class="mut sm">vueltas <input class="inp" type="text" inputmode="numeric" value="${c.vueltas}" data-c="circEdVueltas" data-i="${i}"></label>
      <button class="icb" data-a="circBorrar" data-i="${i}">${ic('trash')}</button></div>
      <textarea rows="4" data-c="circEdEst" data-i="${i}">${esc(c.estaciones.join('\n'))}</textarea></div>`;
  });
  h += `<button class="btn ghost" data-a="circNuevo">${ic('plus')} Añadir circuito</button></section>`;

  h += `<section class="card"><h2>${ic('database')} Datos</h2>
    <div class="fila par"><button class="btn ghost" data-a="exportar">${ic('download-simple')} Exportar JSON</button>
    <label class="btn ghost">${ic('upload-simple')} Importar JSON<input type="file" accept=".json,application/json" data-c="importar" hidden></label></div></section>`;
  return { sub: 'Ajustes', html: h };
}

Object.assign(acciones, {
  async gistConectar(el) {
    const t = document.getElementById('gist-token').value.trim();
    if (!t) return;
    el.disabled = true;
    try { await gist.conectar(t); } catch { /* el estado muestra el error */ }
    rerender();
  },
  async gistSync() { await gist.sincronizar(); rerender(); },
  gistDesconectar() { if (confirm('¿Desconectar? El Gist no se borra.')) { gist.desconectar(); rerender(); } },
  addDescanso() {
    const s = getState();
    const v = document.getElementById('descanso-fecha').value;
    if (!v) return;
    const l = mondayOf(v);
    if (s.descansos.includes(l)) return;
    const it = localizar(s, l);
    if (it?.tipo === 'bloque') {
      const b = it.bloque;
      const ws = semanasDe(s, b);
      const i = ws.findIndex((w) => w.id === it.semana.id);
      if (ws.slice(i).some((w) => DIAS.some((d) => conDatos(s.registros[regKey(b.numero, w.id, d)])))) {
        alert('Esa semana o alguna posterior ya tiene registros.');
        return;
      }
    }
    s.descansos.push(l);
    s.descansos.sort();
    guardar();
    rerender();
  },
  quitarDescanso(el) {
    const s = getState();
    s.descansos = s.descansos.filter((l) => l !== el.dataset.v);
    guardar();
    rerender();
  },
  circNuevo() {
    const s = getState();
    const id = Math.max(0, ...s.catalogoCircuitos.map((c) => c.id)) + 1;
    s.catalogoCircuitos.push({ id, vueltas: 3, estaciones: [] });
    guardar();
    rerender();
  },
  circBorrar(el) {
    const s = getState();
    const c = s.catalogoCircuitos[+el.dataset.i];
    if (!confirm(`¿Borrar el circuito ${c.id}?`)) return;
    s.catalogoCircuitos.splice(+el.dataset.i, 1);
    guardar();
    rerender();
  },
  exportar() {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `b27-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
});

Object.assign(cambios, {
  circEdVueltas(el) {
    const v = parseNum(el.value);
    if (v) { getState().catalogoCircuitos[+el.dataset.i].vueltas = v; guardar(); }
  },
  circEdEst(el) {
    getState().catalogoCircuitos[+el.dataset.i].estaciones = el.value.split('\n').map((x) => x.trim()).filter(Boolean);
    guardar();
  },
  async importar(el) {
    const f = el.files[0];
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!validar(obj)) throw new Error('Formato no válido');
      if (!confirm('Se sustituyen todos los datos actuales. ¿Seguir?')) return;
      reemplazar(obj);
      guardar();
      rerender();
    } catch (e) { alert(e.message); }
  },
});

/* ---------- Editor de plantilla ---------- */

const FORMATOS_LIBRE = {
  series_reps: 'Series × reps',
  series_reps_carga: 'Series × reps + kg',
  series_reps_cada_lado: 'Cada lado',
  superserie: 'Superserie',
  isometrico: 'Isométrico',
  circuito: 'Circuito',
  bloque_libre: 'Bloque libre',
};

const fmtKgCampo = (v) => (v === '+2.5' ? '+2,5' : v === 'semana1' ? 'S1' : v == null ? '' : fmtNum(v));
function parseKgCampo(t) {
  const x = t.trim().toUpperCase();
  if (!x) return null;
  if (x === 'S1') return 'semana1';
  if (x.startsWith('+')) return '+2.5';
  return parseNum(x);
}
const fmtReps = (r) => (Array.isArray(r) ? r.join('+') : r ?? '');
function parseReps(t) {
  const parts = t.split('+').map((x) => parseNum(x)).filter((x) => x != null);
  return parts.length > 1 ? parts : parts[0] ?? null;
}

function getPath(o, p) { return p.split('.').reduce((a, k) => a?.[k], o); }
function setPath(o, p, v) {
  const ks = p.split('.');
  const last = ks.pop();
  const t = ks.reduce((a, k) => a[k], o);
  if (v === undefined || v === null || v === '') delete t[last]; else t[last] = v;
}

const inp = (p, t, val, cls = '') => `<input class="inp ${cls}" type="text" ${t === 'str' ? '' : 'inputmode="decimal"'} value="${esc(val ?? '')}" data-c="ed" data-p="${p}" data-t="${t}">`;

export function vistaEditor(modo) {
  const s = getState();
  if (ui.draftModo !== modo || !ui.draft) {
    ui.draftModo = modo;
    ui.draft = modo === 'nuevo' ? borradorSiguiente(s) : clone(bloqueN(s, +modo) || ultimoBloque(s));
  }
  const b = ui.draft;
  let h = `<div class="ses-head"><div><h1>${modo === 'nuevo' ? `Bloque ${b.numero}` : `Editar bloque ${b.numero}`}</h1>
    <div class="mut">Empieza ${fmtFecha(b.fechaInicio, true)}</div></div></div>`;
  h += `<section class="card"><div class="fila wrap"><span class="lbl">Fase</span>${Object.entries(FASES).map(([k, v]) =>
    `<button class="chip ${b.fase === k ? 'on' : ''}" data-a="edFase" data-v="${k}">${v}</button>`).join('')}</div></section>`;

  h += '<h2 class="h2">Progresión</h2>';
  b.progresion.forEach((prog, pi) => {
    const def = DIAS.flatMap((d) => b.sesiones[d]).find((e) => e.id === prog.ejercicioId);
    if (!def) return;
    h += `<section class="card ed"><b>${esc(def.nombre)}</b> <span class="mut">${DIA_NOMBRE[DIAS.find((d) => b.sesiones[d].includes(def))]}</span><div class="ed-prog">`;
    prog.semanas.forEach((t, si) => {
      const base = `progresion.${pi}.semanas.${si}`;
      h += `<div class="ed-sem"><span class="mut">S${si + 1}</span>`;
      if (t.omitir) h += '<span class="mut sm">No se hace</span>';
      else if (prog.tipo === 'registro') h += `${inp(base + '.salidas', 'num', t.salidas)}<span class="mut sm">salidas</span>${inp(base + '.cronos', 'num', t.cronos)}<span class="mut sm">cronos</span>`;
      else {
        h += `${inp(base + '.series', 'num', t.series)}<span class="mut">×</span>${inp(base + '.reps', 'num', t.reps)}`;
        if (prog.tipo === 'carga') h += `${inp(base + '.kg', 'kg', fmtKgCampo(t.kg), 'kg')}<span class="mut sm">kg</span>`;
      }
      h += '</div>';
    });
    h += '</div></section>';
  });
  h += '<div class="mut sm">kg: número, "+2,5" (sobre la semana anterior) o "S1" (carga de la semana 1). Vacío = a elegir.</div>';

  for (const d of DIAS) {
    h += `<h2 class="h2">${DIA_NOMBRE[d]}</h2>`;
    b.sesiones[d].forEach((e, i) => {
      const base = `sesiones.${d}.${i}`;
      const libre = e.rol !== 'fijo';
      h += `<section class="card ed"><div class="fila">${inp(base + '.nombre', 'str', e.nombre, 'nombre')}
        <button class="icb" data-a="edMover" data-d="${d}" data-i="${i}" data-v="-1">${ic('arrow-up')}</button>
        <button class="icb" data-a="edMover" data-d="${d}" data-i="${i}" data-v="1">${ic('arrow-down')}</button>
        ${libre ? `<button class="icb" data-a="edBorrar" data-d="${d}" data-i="${i}">${ic('trash')}</button>` : `<span class="tag">fijo</span>`}</div>`;
      if (libre) {
        h += `<div class="fila wrap"><select class="inp sel" data-c="edFormato" data-d="${d}" data-i="${i}">${Object.entries(FORMATOS_LIBRE).map(([k, v]) =>
          `<option value="${k}" ${e.formato === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
        if (!['circuito', 'bloque_libre'].includes(e.formato)) {
          h += `${inp(base + '.series', 'num', e.series)}<span class="mut">×</span>`;
          h += e.formato === 'isometrico' ? `${inp(base + '.segundos', 'num', e.segundos)}<span class="mut sm">s</span>` : inp(base + '.reps', 'reps', fmtReps(e.reps), e.formato === 'superserie' ? 'ancho' : '');
        }
        h += '</div>';
      }
      h += `<div class="fila"><span class="lbl sm">Descanso</span>${inp(base + '.descanso', 'str', e.descanso, 'flex')}</div>
        <div class="fila"><span class="lbl sm">Notas</span>${inp(base + '.notas', 'str', e.notas, 'flex')}</div></section>`;
    });
    h += `<button class="btn ghost" data-a="edAnadir" data-d="${d}">${ic('plus')} Añadir a ${DIA_NOMBRE[d].toLowerCase()}</button>`;
  }
  h += `<div class="barra-ed"><button class="btn ghost" data-a="edCancelar">Cancelar</button><button class="btn pri" data-a="edGuardar">${ic('check')} Guardar</button></div>`;
  return { sub: modo === 'nuevo' ? 'Nuevo bloque' : 'Editar plantilla', html: h };
}

Object.assign(acciones, {
  edFase(el) { ui.draft.fase = el.dataset.v; rerender(); },
  edMover(el) {
    const arr = ui.draft.sesiones[el.dataset.d];
    const i = +el.dataset.i, j = i + +el.dataset.v;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    rerender();
  },
  edBorrar(el) {
    const arr = ui.draft.sesiones[el.dataset.d];
    if (!confirm(`¿Quitar "${arr[+el.dataset.i].nombre}"?`)) return;
    arr.splice(+el.dataset.i, 1);
    rerender();
  },
  edAnadir(el) {
    const d = el.dataset.d;
    ui.draft.sesiones[d].push({ id: `ej-${Date.now().toString(36)}`, nombre: 'Nuevo ejercicio', rol: 'libre', formato: 'series_reps', series: 3, reps: 10 });
    rerender();
  },
  edCancelar() {
    ui.draft = null; ui.draftModo = null;
    history.back();
  },
  edGuardar() {
    const s = getState();
    const b = ui.draft;
    for (const d of DIAS) for (const e of b.sesiones[d]) if (!e.nombre?.trim()) { alert('Hay un ejercicio sin nombre.'); return; }
    if (ui.draftModo === 'nuevo') {
      if (s.bloques.some((x) => x.numero === b.numero)) { alert('Ese bloque ya existe.'); return; }
      s.bloques.push(b);
    } else {
      s.bloques[s.bloques.findIndex((x) => x.numero === b.numero)] = b;
    }
    const nuevo = ui.draftModo === 'nuevo';
    ui.draft = null; ui.draftModo = null;
    guardar();
    location.hash = nuevo ? '#/hoy' : '#/bloque/' + b.numero;
  },
});

Object.assign(cambios, {
  ed(el) {
    const t = el.dataset.t;
    const v = t === 'num' ? parseNum(el.value) : t === 'kg' ? parseKgCampo(el.value) : t === 'reps' ? parseReps(el.value) : el.value.trim();
    if (t === 'kg' && v === null) {
      const ks = el.dataset.p.split('.');
      const last = ks.pop();
      getPath(ui.draft, ks.join('.'))[last] = null;
    } else setPath(ui.draft, el.dataset.p, v);
  },
  edFormato(el) {
    const e = ui.draft.sesiones[el.dataset.d][+el.dataset.i];
    const f = el.value;
    if (f === 'superserie' && !Array.isArray(e.reps)) e.reps = [e.reps || 10, e.reps || 10];
    if (f !== 'superserie' && Array.isArray(e.reps)) e.reps = e.reps[0];
    if (f === 'isometrico') e.segundos ??= 30;
    if (['circuito', 'bloque_libre'].includes(f)) { delete e.series; delete e.reps; }
    else { e.series ??= 3; if (f !== 'isometrico') e.reps ??= 10; }
    e.formato = f;
    rerender();
  },
});
