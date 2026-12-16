// Fechas en ISO 'YYYY-MM-DD', calculadas en UTC para evitar líos de zona horaria.
const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const toISO = (d) => d.toISOString().slice(0, 10);

export const addDays = (iso, n) => { const d = parse(iso); d.setUTCDate(d.getUTCDate() + n); return toISO(d); };
export const mondayOf = (iso) => { const d = parse(iso); const wd = (d.getUTCDay() + 6) % 7; return addDays(iso, -wd); };
export const isMonday = (iso) => parse(iso).getUTCDay() === 1;
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const fmtFecha = (iso, conDia = false) => {
  const d = parse(iso);
  const s = `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
  return conDia ? `${DSEM[d.getUTCDay()]} ${s}` : s;
};
export const fmtRango = (a, b) => {
  const da = parse(a), db = parse(b);
  return da.getUTCMonth() === db.getUTCMonth() ? `${da.getUTCDate()}–${fmtFecha(b)}` : `${fmtFecha(a)} – ${fmtFecha(b)}`;
};

export const round25 = (kg) => Math.round(kg / 2.5) * 2.5;
export const fmtNum = (v, dec) => {
  if (v == null || v === '' || Number.isNaN(v)) return '';
  const s = dec != null ? Number(v).toFixed(dec) : String(Math.round(v * 100) / 100);
  return s.replace('.', ',');
};
export const parseNum = (s) => {
  if (s == null) return null;
  const t = String(s).trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clone = (o) => JSON.parse(JSON.stringify(o));
