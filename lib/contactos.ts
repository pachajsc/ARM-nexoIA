// Lógica de filtros, KPIs, orden y textos del panel. Funciones puras: no tocan
// Supabase ni el DOM, y reciben `ahora` (ms) para que el resultado sea predecible.
import { dinero, fechaCorta, finDelDia, inicioDelDia, inicioDelMes } from './format';
import {
  COLUMNAS_EDITABLES,
  ESTADOS,
  type Actividad,
  type CambiosContacto,
  type Contacto,
  type Estado,
  type Temperatura,
} from './types';

const DIA_MS = 24 * 60 * 60 * 1000;

// ---------- Normalización ----------

/** Completa defaults por si llega una fila vieja o un payload de Realtime incompleto. */
export function normalizarContacto(c: Contacto): Contacto {
  return {
    ...c,
    estado: c.estado ?? 'Nuevo',
    etiquetas: Array.isArray(c.etiquetas) ? c.etiquetas : [],
    valor: c.valor == null ? null : Number(c.valor),
    moneda: c.moneda || 'ARS',
    mensajes: c.mensajes ?? 0,
    seguimiento: c.seguimiento ?? null,
  };
}

/** Deja solo las columnas que la app tiene permiso de actualizar. */
export function soloEditables(cambios: Record<string, unknown>): CambiosContacto {
  const limpio: Record<string, unknown> = {};
  for (const col of COLUMNAS_EDITABLES) {
    if (col in cambios) limpio[col] = cambios[col];
  }
  return limpio as CambiosContacto;
}

// ---------- Seguimiento ----------

export type EstadoSeguimiento = 'vencido' | 'hoy' | 'futuro';

export function estadoSeguimiento(iso: string | null, ahora: number): EstadoSeguimiento | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (t < ahora) return 'vencido';
  if (t <= finDelDia(ahora)) return 'hoy';
  return 'futuro';
}

// ---------- Filtros ----------

export type FiltroSeguimiento = '' | 'vencidos' | 'hoy' | 'semana' | 'pendientes' | 'reaparecieron';

export interface Filtros {
  busqueda: string;
  temperatura: '' | Temperatura;
  /** '' = todos, 'yo', 'sin' = sin asignar, o un user_id */
  asignado: string;
  seguimiento: FiltroSeguimiento;
  /** Solo lo usa la grilla */
  estado: '' | Estado;
  /** '' = todos, 'sin' = sin origen, o el texto exacto del origen */
  origen: string;
}

export const FILTROS_INICIALES: Filtros = {
  busqueda: '',
  temperatura: '',
  asignado: '',
  seguimiento: '',
  estado: '',
  origen: '',
};

export function hayFiltros(f: Filtros) {
  return Boolean(f.busqueda.trim() || f.temperatura || f.asignado || f.seguimiento || f.estado || f.origen);
}

function pasaSeguimiento(c: Contacto, filtro: FiltroSeguimiento, ahora: number) {
  if (!filtro) return true;
  if (filtro === 'pendientes') return c.seguimiento === 'pendiente';
  if (filtro === 'reaparecieron') return c.seguimiento === 'reaparecio';
  if (!c.seguimiento_at) return false;
  const t = new Date(c.seguimiento_at).getTime();
  if (filtro === 'vencidos') return t < ahora;
  if (filtro === 'hoy') return t >= inicioDelDia(ahora) && t <= finDelDia(ahora);
  return t >= ahora && t <= ahora + 7 * DIA_MS;
}

function pasaAsignado(c: Contacto, filtro: string, userId: string) {
  if (!filtro) return true;
  if (filtro === 'yo') return c.asignado_a === userId;
  if (filtro === 'sin') return !c.asignado_a;
  return c.asignado_a === filtro;
}

function pasaOrigen(c: Contacto, filtro: string) {
  if (!filtro) return true;
  if (filtro === 'sin') return !c.origen?.trim();
  return c.origen?.trim() === filtro;
}

/** Aplica los filtros compartidos. El de estado solo si `conEstado` (vista grilla). */
export function filtrarContactos(
  contactos: Contacto[],
  f: Filtros,
  userId: string,
  ahora: number,
  conEstado = false,
): Contacto[] {
  const q = f.busqueda.trim().toLowerCase();
  return contactos.filter(
    (c) =>
      (!f.temperatura || c.temperatura === f.temperatura) &&
      pasaAsignado(c, f.asignado, userId) &&
      pasaSeguimiento(c, f.seguimiento, ahora) &&
      (!conEstado || !f.estado || c.estado === f.estado) &&
      pasaOrigen(c, f.origen) &&
      (!q ||
        [c.nombre, c.telefono, c.interes, c.email, c.origen, ...(c.etiquetas ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  );
}

// ---------- KPIs ----------

export interface Kpis {
  total: number;
  calientes: number;
  seguimientosHoy: number;
  ganadoMes: { moneda: string; total: number }[];
  /** Ganados / (Ganados + Perdidos), en %; null si todavía no hay cerrados */
  conversion: number | null;
}

export function calcularKpis(contactos: Contacto[], ahora: number): Kpis {
  const finHoy = finDelDia(ahora);
  const mes = inicioDelMes(ahora);
  let calientes = 0;
  let seguimientosHoy = 0;
  let ganados = 0;
  let perdidos = 0;
  const porMoneda = new Map<string, number>();

  for (const c of contactos) {
    if (c.temperatura === 'caliente') calientes += 1;
    if (c.seguimiento_at && new Date(c.seguimiento_at).getTime() <= finHoy) seguimientosHoy += 1;
    if (c.estado === 'Ganado') ganados += 1;
    if (c.estado === 'Perdido') perdidos += 1;
    if (c.estado === 'Ganado' && c.valor != null && c.cerrado_at && new Date(c.cerrado_at).getTime() >= mes) {
      porMoneda.set(c.moneda, (porMoneda.get(c.moneda) ?? 0) + Number(c.valor));
    }
  }

  return {
    total: contactos.length,
    calientes,
    seguimientosHoy,
    ganadoMes: [...porMoneda].map(([moneda, total]) => ({ moneda, total })),
    conversion: ganados + perdidos ? Math.round((ganados / (ganados + perdidos)) * 100) : null,
  };
}

// ---------- Orden ----------

/** Tablero: seguimientos vencidos primero, después por puntaje descendente. */
export function ordenarParaTablero(lista: Contacto[], ahora: number): Contacto[] {
  return [...lista].sort((a, b) => {
    const va = estadoSeguimiento(a.seguimiento_at, ahora) === 'vencido' ? 1 : 0;
    const vb = estadoSeguimiento(b.seguimiento_at, ahora) === 'vencido' ? 1 : 0;
    if (va !== vb) return vb - va;
    return (b.puntaje ?? -1) - (a.puntaje ?? -1);
  });
}

export type ColumnaOrden =
  | 'nombre'
  | 'estado'
  | 'temperatura'
  | 'puntaje'
  | 'interes'
  | 'origen'
  | 'asignado'
  | 'seguimiento'
  | 'valor'
  | 'ultima';
export type Direccion = 'asc' | 'desc';

const PESO_TEMP: Record<Temperatura, number> = { frio: 1, tibio: 2, caliente: 3 };

function claveOrden(c: Contacto, col: ColumnaOrden, emailDe: Map<string, string>): string | number | null {
  switch (col) {
    case 'nombre':
      return c.nombre?.toLowerCase() || null;
    case 'estado':
      return ESTADOS.indexOf(c.estado);
    case 'temperatura':
      return c.temperatura ? PESO_TEMP[c.temperatura] : null;
    case 'puntaje':
      return c.puntaje;
    case 'interes':
      return c.interes?.toLowerCase() || null;
    case 'origen':
      return c.origen?.toLowerCase() || null;
    case 'asignado':
      return c.asignado_a ? (emailDe.get(c.asignado_a) ?? c.asignado_a) : null;
    case 'seguimiento':
      return c.seguimiento_at ? new Date(c.seguimiento_at).getTime() : null;
    case 'valor':
      return c.valor;
    case 'ultima':
      return c.ultima_interaccion ? new Date(c.ultima_interaccion).getTime() : null;
  }
}

/** Grilla: orden por columna; los vacíos van siempre al final. */
export function ordenarParaGrilla(
  lista: Contacto[],
  col: ColumnaOrden,
  dir: Direccion,
  emailDe: Map<string, string> = new Map(),
): Contacto[] {
  const signo = dir === 'asc' ? 1 : -1;
  return [...lista].sort((a, b) => {
    const ka = claveOrden(a, col, emailDe);
    const kb = claveOrden(b, col, emailDe);
    if (ka == null && kb == null) return 0;
    if (ka == null) return 1;
    if (kb == null) return -1;
    if (typeof ka === 'number' && typeof kb === 'number') return (ka - kb) * signo;
    return String(ka).localeCompare(String(kb), 'es') * signo;
  });
}

/** Dirección con la que arranca cada columna al hacerle clic por primera vez. */
export function direccionInicial(col: ColumnaOrden): Direccion {
  return ['puntaje', 'valor', 'ultima', 'temperatura'].includes(col) ? 'desc' : 'asc';
}

// ---------- Textos ----------

export function iniciales(email: string | undefined) {
  if (!email) return '?';
  const partes = email.split('@')[0].split(/[._-]+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase() || '?';
}

export function nombreCorto(email: string | undefined) {
  return email ? email.split('@')[0] : '—';
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);

/** Texto legible de una actividad del timeline. */
export function describirActividad(a: Actividad, emailDe: Map<string, string>): string {
  const d = a.detalle ?? {};
  switch (a.tipo) {
    case 'creado':
      return `Entró por ${str(d.canal) ?? 'el chatbot'}`;
    case 'estado':
      return `Pasó de ${str(d.de) ?? '—'} a ${str(d.a) ?? '—'}`;
    case 'temperatura': {
      const puntaje = d.puntaje != null ? ` (${d.puntaje})` : '';
      return `Temperatura: ${str(d.de) ?? 'sin calificar'} → ${str(d.a) ?? 'sin calificar'}${puntaje}`;
    }
    case 'nota': {
      const t = str(d.texto);
      if (!t) return 'Borró las notas';
      return `Actualizó las notas: “${t.length > 120 ? `${t.slice(0, 120)}…` : t}”`;
    }
    case 'seguimiento': {
      const f = str(d.fecha);
      return f ? `Seguimiento agendado para el ${fechaCorta(f)}` : 'Quitó el seguimiento';
    }
    case 'asignado': {
      const id = str(d.a);
      return id ? `Asignado a ${emailDe.get(id) ?? 'otro miembro del equipo'}` : 'Quedó sin asignar';
    }
    case 'valor':
      return d.valor != null ? `Valor: ${dinero(Number(d.valor), str(d.moneda) ?? 'ARS')}` : 'Quitó el valor';
    case 'llamada':
      return str(d.texto) ? `Llamada: ${d.texto}` : 'Registró una llamada';
    case 'comentario':
      return str(d.texto) ?? 'Comentario';
  }
}

export function autorActividad(a: Actividad, emailDe: Map<string, string>) {
  if (!a.user_id) return 'Bot';
  return emailDe.get(a.user_id) ?? 'Equipo';
}
