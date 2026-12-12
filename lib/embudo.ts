// Embudo único del tablero: une prospectos (los que contactamos nosotros) y leads (los que escribieron)
// en 4 etapas. No cambia la base: es solo cómo se agrupan y se nombran los estados que ya existen.
// Funciones puras, sin Supabase ni DOM.
import type { Contacto, Estado, EstadoProspecto, Prospecto } from './types';

/** Columnas del tablero, en orden. */
export const ETAPAS = ['Contactado', 'Respondió', 'Interesado', 'Cliente'] as const;
export type Etapa = (typeof ETAPAS)[number];

/** Además de las columnas, dos listas plegadas: antes del tablero y al final. */
export type Lugar = Etapa | 'Por contactar' | 'Descartado';

export const AYUDA_ETAPA: Record<Etapa, string> = {
  Contactado: 'Le escribiste y todavía no contestó',
  Respondió: 'Contestó: falta ver si le interesa',
  Interesado: 'Pidió precio, demo o reunión',
  Cliente: 'Aceptó y arrancan',
};

/** Estado guardado de un lead → lugar en el embudo. */
export function lugarDeContacto(c: Pick<Contacto, 'estado'>): Lugar {
  switch (c.estado) {
    case 'En negociación':
      return 'Interesado';
    case 'Ganado':
      return 'Cliente';
    case 'Perdido':
      return 'Descartado';
    default:
      // Nuevo y Contactado: la persona ya escribió.
      return 'Respondió';
  }
}

/** Lugar del embudo → estado que se guarda en el lead. Contactado y Por contactar no aplican a un lead. */
export function estadoParaLugar(l: Lugar): Estado | null {
  switch (l) {
    case 'Respondió':
      return 'Nuevo';
    case 'Interesado':
      return 'En negociación';
    case 'Cliente':
      return 'Ganado';
    case 'Descartado':
      return 'Perdido';
    default:
      return null;
  }
}

/** Estado guardado de un prospecto → lugar en el embudo. */
export function lugarDeProspecto(p: Pick<Prospecto, 'estado'>): Lugar {
  switch (p.estado) {
    case 'Enviado':
      return 'Contactado';
    case 'Respondió':
      return 'Respondió';
    case 'Cliente':
      return 'Cliente';
    case 'Descartado':
      return 'Descartado';
    default:
      // Pendiente y Tiene web
      return 'Por contactar';
  }
}

/** Lugar del embudo → estado del prospecto. Interesado no existe para un prospecto: primero pasa a lead. */
export function estadoProspectoPara(l: Lugar, actual: EstadoProspecto): EstadoProspecto | null {
  switch (l) {
    case 'Por contactar':
      return actual === 'Tiene web' ? 'Tiene web' : 'Pendiente';
    case 'Contactado':
      return 'Enviado';
    case 'Respondió':
      return 'Respondió';
    case 'Descartado':
      return 'Descartado';
    default:
      return null;
  }
}

// ---------- Ítems del tablero ----------

export type Item =
  | { tipo: 'lead'; id: string; lugar: Lugar; fecha: string; c: Contacto }
  | { tipo: 'prospecto'; id: string; lugar: Lugar; fecha: string; p: Prospecto };

export const idLead = (id: number) => `c:${id}`;
export const idProspecto = (id: number) => `p:${id}`;

/**
 * Une leads y prospectos. Un prospecto que ya tiene su lead cargado no se muestra
 * (el lead lo representa), así nadie aparece dos veces.
 */
export function armarItems(contactos: Contacto[], prospectos: Prospecto[]): Item[] {
  const leads = new Set(contactos.map((c) => c.id));
  const items: Item[] = contactos.map((c) => ({
    tipo: 'lead',
    id: idLead(c.id),
    lugar: lugarDeContacto(c),
    fecha: c.ultima_interaccion ?? c.updated_at ?? c.created_at,
    c,
  }));
  for (const p of prospectos) {
    if (p.contacto_id != null && leads.has(p.contacto_id)) continue;
    items.push({
      tipo: 'prospecto',
      id: idProspecto(p.id),
      lugar: lugarDeProspecto(p),
      fecha: p.respondio_at ?? p.fecha_contacto ?? p.updated_at ?? '',
      p,
    });
  }
  return items;
}

/** Lo más reciente arriba; a igual fecha, por nombre. */
export function ordenarItems(lista: Item[]): Item[] {
  return [...lista].sort((a, b) => {
    if (a.fecha !== b.fecha) return b.fecha.localeCompare(a.fecha);
    return nombreItem(a).localeCompare(nombreItem(b), 'es');
  });
}

export function nombreItem(i: Item): string {
  return i.tipo === 'lead' ? i.c.nombre || 'Sin nombre' : i.p.nombre;
}

export function telefonoItem(i: Item): string {
  return ((i.tipo === 'lead' ? i.c.telefono : i.p.telefono) ?? '').replace(/\D/g, '');
}

export function origenItem(i: Item): string | null {
  return i.tipo === 'lead' ? i.c.origen : i.p.origen;
}

/** Búsqueda libre sobre los dos tipos. */
export function coincide(i: Item, busqueda: string): boolean {
  const q = busqueda.trim().toLowerCase();
  if (!q) return true;
  const campos =
    i.tipo === 'lead'
      ? [i.c.nombre, i.c.telefono, i.c.interes, i.c.email, i.c.origen, ...(i.c.etiquetas ?? [])]
      : [i.p.nombre, i.p.telefono, i.p.rubro, i.p.zona, i.p.origen];
  return campos.join(' ').toLowerCase().includes(q);
}

/** Destinos que ofrece el menú "Mover a…" según el tipo de tarjeta. */
export function destinosPara(i: Item): Lugar[] {
  if (i.tipo === 'lead') return ['Respondió', 'Interesado', 'Cliente', 'Descartado'];
  return ['Por contactar', 'Contactado', 'Respondió', 'Interesado', 'Cliente', 'Descartado'];
}
