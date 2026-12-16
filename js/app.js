import { cargar, setOnSave } from './store.js';
import * as gist from './gist.js';
import { acciones, cambios, ic } from './ui.js';
import { setRerender } from './sesion.js';
import { vistaHoy, vistaSesion, vistaSemana, vistaBloque, vistaProgreso, setRerenderVistas } from './vistas.js';
import { vistaAjustes, vistaEditor, setRerenderAjustes } from './ajustes.js';
import { activarTooltips } from './charts.js';

const main = document.getElementById('main');
const sub = document.getElementById('sub');
const syncEl = document.getElementById('sync');

const TABS = [
  ['hoy', 'barbell', 'Hoy'],
  ['semana', 'calendar-blank', 'Semana'],
  ['bloque', 'table', 'Bloque'],
  ['progreso', 'chart-line-up', 'Progreso'],
  ['ajustes', 'gear-six', 'Ajustes'],
];

function ruta() {
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return p.length ? p : ['hoy'];
}

function render() {
  const [r, a, b, c] = ruta();
  let v;
  switch (r) {
    case 'sesion': v = vistaSesion(+a, +b, c); break;
    case 'semana': v = vistaSemana(a, b); break;
    case 'bloque': v = vistaBloque(a); break;
    case 'progreso': v = vistaProgreso(); break;
    case 'ajustes': v = vistaAjustes(); break;
    case 'editor': v = vistaEditor(a); break;
    default: v = vistaHoy();
  }
  const y = window.scrollY;
  main.innerHTML = v.html;
  main.classList.toggle('ancho', !!v.ancho);
  sub.textContent = v.sub || '';
  window.scrollTo(0, y);
  const tab = { sesion: 'semana', editor: 'ajustes' }[r] || r;
  for (const el of document.querySelectorAll('#tabs a')) el.classList.toggle('on', el.dataset.t === tab);
}

function pintarSync(e) {
  const m = { off: '', ok: 'cloud-check', pendiente: 'cloud-arrow-up', sync: 'cloud-arrow-up', error: 'cloud-slash' };
  syncEl.innerHTML = m[e.e] ? ic(m[e.e]) : '';
  syncEl.className = `sync ${e.e}`;
  if (location.hash.startsWith('#/ajustes') && !document.activeElement?.matches('input, textarea')) render();
}

document.getElementById('tabs').innerHTML = TABS.map(([t, i, n]) => `<a href="#/${t}" data-t="${t}">${ic(i)}<span>${n}</span></a>`).join('');

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || !acciones[el.dataset.a]) return;
  ev.preventDefault();
  acciones[el.dataset.a](el, ev);
});
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-c]');
  if (el && cambios[el.dataset.c]) cambios[el.dataset.c](el, ev);
});
// Al tocar un campo numérico, seleccionar su contenido para sobrescribir directamente.
document.addEventListener('focusin', (ev) => {
  if (ev.target.matches('.stp input, .crono input')) setTimeout(() => ev.target.select(), 0);
});
// Intro en un campo: cerrar teclado.
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.matches('input')) ev.target.blur();
});

let ultimaRuta = location.hash;
window.addEventListener('hashchange', () => {
  const nueva = location.hash.split('/')[1] !== ultimaRuta.split('/')[1] || location.hash !== ultimaRuta;
  ultimaRuta = location.hash;
  render();
  if (nueva) window.scrollTo(0, 0);
});

setRerender(render);
setRerenderVistas(render);
setRerenderAjustes(render);
activarTooltips(main);

await cargar();
setOnSave(() => gist.programar());
gist.init(pintarSync, render);
render();
gist.sincronizar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
