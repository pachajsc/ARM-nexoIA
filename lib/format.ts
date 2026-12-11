// Fechas y montos. Se formatea siempre en hora de Argentina para que el render del
// servidor (Vercel, UTC) y el del navegador den el mismo resultado.
export const ZONA = 'America/Argentina/Buenos_Aires';
const OFFSET = '-03:00'; // Argentina no usa horario de verano
const DIA_MS = 24 * 60 * 60 * 1000;

export function fecha(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: ZONA });
}

const fmtCorta = new Intl.DateTimeFormat('es-AR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: ZONA,
});

/** "jue 11/12 10:00" */
export function fechaCorta(iso: string | null) {
  if (!iso) return '—';
  const p = Object.fromEntries(fmtCorta.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${(p.weekday ?? '').replace('.', '')} ${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

/** "17/11". Acepta una fecha sola ("2026-11-17", se toma como día de Argentina) o un timestamp. */
export function diaMes(valor: string | null) {
  if (!valor) return '—';
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T12:00:00${OFFSET}` : valor;
  const p = Object.fromEntries(fmtCorta.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}`;
}

/** "2026-11-17" de hoy, en hora de Argentina. */
export function hoyISO(ms = Date.now()) {
  return fmtDia.format(new Date(ms));
}

const fmtDia = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: ZONA });

/** Inicio del día (hora de Argentina) que contiene a `ms`. */
export function inicioDelDia(ms: number) {
  return new Date(`${fmtDia.format(new Date(ms))}T00:00:00${OFFSET}`).getTime();
}

export function finDelDia(ms: number) {
  return inicioDelDia(ms) + DIA_MS - 1;
}

export function inicioDelMes(ms: number) {
  return new Date(`${fmtDia.format(new Date(ms)).slice(0, 7)}-01T00:00:00${OFFSET}`).getTime();
}

/** "recién", "hace 5 min", "hace 2 h", "hace 3 d" o la fecha. */
export function relativo(iso: string | null, ahora: number) {
  if (!iso) return '—';
  const diff = ahora - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `hace ${d} d`;
  return new Date(iso).toLocaleDateString('es-AR', { dateStyle: 'short', timeZone: ZONA });
}

/** "ARS 150.000" */
export function dinero(valor: number | null, moneda: string) {
  if (valor == null) return '—';
  return `${moneda} ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
}

// --- input datetime-local (solo en el navegador, en la hora local del dispositivo) ---
const dos = (n: number) => String(n).padStart(2, '0');

export function aInputLocal(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

export function desdeInputLocal(valor: string) {
  if (!valor) return null;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Atajos para agendar un seguimiento: siempre a las 10:00. */
export function atajoSeguimiento(tipo: 'manana' | 'tres' | 'semana', base = new Date()) {
  const d = new Date(base);
  if (tipo === 'manana') d.setDate(d.getDate() + 1);
  else if (tipo === 'tres') d.setDate(d.getDate() + 3);
  else d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); // próximo lunes
  d.setHours(10, 0, 0, 0);
  return aInputLocal(d.toISOString());
}
