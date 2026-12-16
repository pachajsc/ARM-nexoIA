export const ESTADOS = ['Nuevo', 'Contactado', 'En negociación', 'Ganado', 'Perdido'] as const;
export type Estado = (typeof ESTADOS)[number];
export type Temperatura = 'caliente' | 'tibio' | 'frio';
export const TEMP_LABEL: Record<Temperatura, string> = { caliente: 'Caliente', tibio: 'Tibio', frio: 'Frío' };

export const MONEDAS = ['ARS', 'USD'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const MOTIVOS_PERDIDA = ['Precio', 'No respondió', 'Eligió a otro', 'No era el momento', 'Otro'] as const;

export type Vista = 'tablero' | 'grilla';

/** Estado del seguimiento automático que maneja n8n (columna `seguimiento`). */
export type Seguimiento = 'enviado' | 'respondio' | 'pendiente' | 'reaparecio';
export const SEGUIMIENTO_LABEL: Record<Seguimiento, string> = {
  enviado: 'Seguimiento enviado',
  respondio: 'Respondió',
  pendiente: 'Pendiente',
  reaparecio: 'Reapareció',
};

export interface Negocio {
  id: string;
  nombre: string;
  rubro: string | null;
}

export interface Contacto {
  id: number;
  negocio_id: string;
  telefono: string;
  canal: string;
  nombre: string | null;
  email: string | null;
  interes: string | null;
  respuestas: Record<string, string> | null;
  estado: Estado;
  puntaje: number | null;
  temperatura: Temperatura | null;
  resumen: string | null;
  proximo_paso: string | null;
  ultimo_mensaje: string | null;
  ultima_interaccion: string | null;
  notas: string | null;
  avisado_caliente: boolean;
  // v2
  seguimiento_at: string | null;
  valor: number | null;
  moneda: string;
  motivo_perdida: string | null;
  cerrado_at: string | null;
  asignado_a: string | null;
  origen: string | null;
  etiquetas: string[];
  // Registro automático y seguimiento (los escriben las funciones que llama n8n)
  mensajes: number;
  seguimiento: Seguimiento | null;
  created_at: string;
  updated_at: string;
}

/** Únicas columnas de contactos que la app puede actualizar (grant por columna en Supabase). */
export const COLUMNAS_EDITABLES = [
  'estado',
  'notas',
  'seguimiento_at',
  'valor',
  'moneda',
  'motivo_perdida',
  'asignado_a',
  'origen',
  'etiquetas',
] as const;
export type ColumnaEditable = (typeof COLUMNAS_EDITABLES)[number];
export type CambiosContacto = Partial<Pick<Contacto, ColumnaEditable>>;

export type AutorMensaje = 'cliente' | 'bot' | 'equipo';

export interface Mensaje {
  id: number;
  negocio_id: string;
  telefono: string;
  contacto_id: number | null;
  autor: AutorMensaje;
  texto: string;
  created_at: string;
}

export type TipoActividad =
  | 'creado'
  | 'estado'
  | 'temperatura'
  | 'nota'
  | 'seguimiento'
  | 'asignado'
  | 'valor'
  | 'llamada'
  | 'comentario';

export interface Actividad {
  id: number;
  negocio_id: string;
  contacto_id: number;
  tipo: TipoActividad;
  detalle: Record<string, unknown>;
  user_id: string | null; // null = bot / sistema
  created_at: string;
}

export interface Miembro {
  user_id: string;
  email: string;
  rol: string;
}

// ---------- Prospectos (etapa previa: negocios que contactamos nosotros) ----------

/** Estados guardados en `prospectos.estado` (vienen de la planilla Prospectos_NexoIA). */
export type EstadoProspecto = 'Pendiente' | 'Enviado' | 'Tiene web' | 'Respondió' | 'Cliente' | 'Descartado';

/** Columnas del tablero de prospección y el estado que guarda cada una. */
export const ETAPAS_PROSPECTO = ['Pendiente', 'Contactado', 'Respondió'] as const;
export type EtapaProspecto = (typeof ETAPAS_PROSPECTO)[number];
export const ESTADO_DE_ETAPA: Record<EtapaProspecto, EstadoProspecto> = {
  Pendiente: 'Pendiente',
  Contactado: 'Enviado',
  Respondió: 'Respondió',
};

export interface Prospecto {
  id: number;
  negocio_id: string;
  nombre: string;
  telefono: string | null;
  rubro: string | null;
  zona: string | null;
  web: string | null;
  estado: EstadoProspecto;
  tanda: string | null;
  fecha_contacto: string | null;
  notas: string | null;
  origen: string;
  contacto_id: number | null;
  respondio_at: string | null;
  /** Primer mensaje listo para mandar a mano por WhatsApp (puede venir vacío). */
  mensaje: string | null;
  /** Qué ofrecerle según lo que le falta ("Web + agenda", "Agenda online", "Descartar: …"). */
  oferta: string | null;
  /** Mensaje pensado para esa oferta (no se envió). */
  mensaje_oferta: string | null;
  updated_at: string;
}

/** Columnas que lee el panel (la tabla tiene más). */
export const COLUMNAS_PROSPECTO =
  'id, negocio_id, nombre, telefono, rubro, zona, web, estado, tanda, fecha_contacto, notas, origen, contacto_id, respondio_at, mensaje, oferta, mensaje_oferta, updated_at';
