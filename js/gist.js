import { getState, reemplazar, validar } from './store.js';

const CFG = 'b27-gist';
const FILE = 'b27.json';
const API = 'https://api.github.com';

export const cfg = () => JSON.parse(localStorage.getItem(CFG) || '{}');
const setCfg = (c) => localStorage.setItem(CFG, JSON.stringify(c));

let timer = null;
let estado = { e: 'off' }; // off | ok | pendiente | sync | error
let onEstado = () => {};
let onDescarga = () => {};
export const getEstado = () => estado;
export const init = (fnEstado, fnDescarga) => { onEstado = fnEstado; onDescarga = fnDescarga; if (cfg().token) set('ok'); };

function set(e, msg) {
  estado = { e, msg, t: e === 'ok' ? new Date() : estado.t };
  onEstado(estado);
}

async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${cfg().token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error(r.status === 401 ? 'Token no válido' : r.status === 403 ? 'Sin permiso (¿scope gist?)' : `GitHub ${r.status}`);
  return r.json();
}

async function buscarGist() {
  for (let p = 1; p <= 10; p++) {
    const list = await api(`/gists?per_page=100&page=${p}`);
    const g = list.find((x) => x.files && x.files[FILE]);
    if (g) return g.id;
    if (list.length < 100) break;
  }
  return null;
}

async function leer(id) {
  const g = await api(`/gists/${id}`);
  const f = g.files?.[FILE];
  if (!f) return null;
  const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
  return JSON.parse(txt);
}

const contenido = () => JSON.stringify(getState());

async function subir(keepalive = false) {
  const c = cfg();
  if (!c.token) return;
  if (!c.id) {
    const g = await api('/gists', { method: 'POST', body: JSON.stringify({ description: 'B27', public: false, files: { [FILE]: { content: contenido() } } }) });
    setCfg({ ...c, id: g.id });
    return;
  }
  await api(`/gists/${c.id}`, { method: 'PATCH', keepalive, body: JSON.stringify({ files: { [FILE]: { content: contenido() } } }) });
}

/** Al abrir la app o volver a ella: gana la versión más reciente. */
export async function sincronizar() {
  const c = cfg();
  if (!c.token || !navigator.onLine) return;
  set('sync');
  try {
    if (!c.id) {
      const id = await buscarGist();
      if (id) setCfg({ ...c, id });
    }
    const id = cfg().id;
    const remoto = id ? await leer(id) : null;
    const local = getState();
    if (remoto && validar(remoto) && remoto.updatedAt > local.updatedAt) {
      reemplazar(remoto);
      onDescarga();
    } else if (!remoto || local.updatedAt > remoto.updatedAt) {
      await subir();
    }
    set('ok');
  } catch (e) {
    set('error', e.message);
  }
}

/** Tras cada cambio: sube a los pocos segundos. */
export function programar() {
  if (!cfg().token) return;
  set('pendiente');
  clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = null;
    if (!navigator.onLine) return;
    set('sync');
    try { await subir(); set('ok'); } catch (e) { set('error', e.message); }
  }, 3000);
}

export async function conectar(token) {
  setCfg({ token: token.trim() });
  await sincronizar();
  if (estado.e === 'error') { const m = estado.msg; localStorage.removeItem(CFG); set('off'); throw new Error(m); }
}

export function desconectar() {
  localStorage.removeItem(CFG);
  clearTimeout(timer);
  set('off');
}

window.addEventListener('online', () => { if (estado.e === 'pendiente' || estado.e === 'error') programar(); });
document.addEventListener('visibilitychange', () => {
  if (!cfg().token) return;
  if (document.visibilityState === 'hidden' && timer) {
    clearTimeout(timer); timer = null;
    subir(true).then(() => set('ok')).catch((e) => set('error', e.message));
  } else if (document.visibilityState === 'visible' && !timer) {
    sincronizar();
  }
});
