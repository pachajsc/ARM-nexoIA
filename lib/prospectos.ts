// Lógica pura de la etapa de prospección y de las etiquetas de origen.
import type { EstadoProspecto, EtapaProspecto, Prospecto } from './types';

/** En qué columna del tablero cae cada prospecto. Cliente y Descartado no se muestran. */
export function etapaDe(p: Prospecto): EtapaProspecto | null {
  switch (p.estado) {
    case 'Pendiente':
    case 'Tiene web':
      return 'Pendiente';
    case 'Enviado':
      return 'Contactado';
    case 'Respondió':
      return 'Respondió';
    default:
      return null;
  }
}

export function filtrarProspectos(lista: Prospecto[], busqueda: string): Prospecto[] {
  const q = busqueda.trim().toLowerCase();
  if (!q) return lista;
  return lista.filter((p) =>
    [p.nombre, p.telefono, p.rubro, p.zona, p.tanda, p.oferta].join(' ').toLowerCase().includes(q),
  );
}

/** Respondió: los más recientes arriba. El resto: por fecha de contacto (más nuevos arriba) y nombre. */
export function ordenarProspectos(lista: Prospecto[]): Prospecto[] {
  return [...lista].sort((a, b) => {
    const ra = a.respondio_at ?? '';
    const rb = b.respondio_at ?? '';
    if (ra !== rb) return rb.localeCompare(ra);
    const fa = a.fecha_contacto ?? '';
    const fb = b.fecha_contacto ?? '';
    if (fa !== fb) return fb.localeCompare(fa);
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

/** Al mover de columna: qué cambia en la fila. "Tiene web" se conserva mientras siga en Pendiente. */
export function cambiosPorEtapa(p: Prospecto, estado: EstadoProspecto, hoy: string): Partial<Prospecto> {
  const cambios: Partial<Prospecto> = { estado };
  if (estado === 'Enviado' && !p.fecha_contacto) cambios.fecha_contacto = hoy;
  return cambios;
}

// ---------- Origen ----------

const ORIGEN_CORTO: Record<string, string> = {
  'google maps': 'Maps',
  maps: 'Maps',
  instagram: 'Instagram',
  'sitio web': 'Web',
  web: 'Web',
  referido: 'Referido',
  'video demo': 'Video',
  agencia: 'Agencia',
  'whatsapp directo': 'WhatsApp',
};

/** Texto corto para la etiqueta de origen ("Google Maps" → "Maps"). */
export function origenCorto(origen: string | null | undefined): string | null {
  const o = origen?.trim();
  if (!o) return null;
  return ORIGEN_CORTO[o.toLowerCase()] ?? o;
}

/** Clase de color de la etiqueta (las desconocidas quedan en gris). */
export function claseOrigen(origen: string | null | undefined): string {
  const corto = origenCorto(origen)?.toLowerCase() ?? '';
  return ['maps', 'instagram', 'web', 'referido', 'video', 'agencia', 'whatsapp'].includes(corto) ? `o-${corto}` : '';
}


// ---------- Oferta ----------

/** Texto corto de la oferta para la tarjeta ("Descartar: cadena grande" → "Descartar"). */
export function ofertaCorta(oferta: string | null | undefined): string | null {
  const o = oferta?.trim();
  if (!o) return null;
  return o.split(':')[0].replace(/\s*\(.*\)\s*$/, '').trim() || o;
}

/** Clase de color: descartar en gris, revisar en amarillo, el resto en el color de acento. */
export function claseOferta(oferta: string | null | undefined): string {
  const o = oferta?.trim().toLowerCase() ?? '';
  if (!o) return '';
  if (o.startsWith('descartar')) return 'descartar';
  if (o.startsWith('verificar') || o.startsWith('recalificar') || o.includes('verificar')) return 'revisar';
  return 'ofrecer';
}
