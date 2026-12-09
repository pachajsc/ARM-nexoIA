export const ESTADOS = ['Nuevo', 'Contactado', 'En negociación', 'Ganado', 'Perdido'] as const;
export type Estado = (typeof ESTADOS)[number];
export type Temperatura = 'caliente' | 'tibio' | 'frio';
export const TEMP_LABEL: Record<Temperatura, string> = { caliente: '🔥 Caliente', tibio: 'Tibio', frio: 'Frío' };

export interface Negocio {
  id: string;
  nombre: string;
  rubro: string | null;
}

export interface NegocioResumen extends Negocio {
  contactos: number;
  calientes: number;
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
  created_at: string;
  updated_at: string;
}
