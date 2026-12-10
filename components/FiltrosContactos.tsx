'use client';

import { FILTROS_INICIALES, hayFiltros, type Filtros } from '@/lib/contactos';
import { ESTADOS, type Miembro } from '@/lib/types';

interface Props {
  filtros: Filtros;
  onChange: (f: Filtros) => void;
  miembros: Miembro[];
  userId: string;
  /** El filtro por estado solo tiene sentido en la grilla (el tablero ya separa por estado). */
  conEstado: boolean;
}

export default function FiltrosContactos({ filtros: f, onChange, miembros, userId, conEstado }: Props) {
  const set = <K extends keyof Filtros>(k: K, v: Filtros[K]) => onChange({ ...f, [k]: v });
  const otros = miembros.filter((m) => m.user_id !== userId);

  return (
    <div className="filtros" role="search">
      <input
        type="search"
        className="filtro-busqueda"
        placeholder="Buscar por nombre, teléfono, interés, email o etiqueta…"
        aria-label="Buscar contacto"
        value={f.busqueda}
        onChange={(e) => set('busqueda', e.target.value)}
      />
      <select
        aria-label="Filtrar por temperatura"
        value={f.temperatura}
        onChange={(e) => set('temperatura', e.target.value as Filtros['temperatura'])}
      >
        <option value="">Todas las temperaturas</option>
        <option value="caliente">Calientes</option>
        <option value="tibio">Tibios</option>
        <option value="frio">Fríos</option>
      </select>
      <select aria-label="Filtrar por asignado" value={f.asignado} onChange={(e) => set('asignado', e.target.value)}>
        <option value="">Todos los asignados</option>
        <option value="yo">Asignados a mí</option>
        <option value="sin">Sin asignar</option>
        {otros.map((m) => (
          <option key={m.user_id} value={m.user_id}>
            {m.email}
          </option>
        ))}
      </select>
      <select
        aria-label="Filtrar por seguimiento"
        value={f.seguimiento}
        onChange={(e) => set('seguimiento', e.target.value as Filtros['seguimiento'])}
      >
        <option value="">Todos los seguimientos</option>
        <option value="vencidos">Vencidos</option>
        <option value="hoy">Para hoy</option>
        <option value="semana">Próximos 7 días</option>
        <option value="pendientes">Pendientes</option>
        <option value="reaparecieron">Reaparecieron</option>
      </select>
      {conEstado && (
        <select
          aria-label="Filtrar por estado"
          value={f.estado}
          onChange={(e) => set('estado', e.target.value as Filtros['estado'])}
        >
          <option value="">Todos los estados</option>
          {ESTADOS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
      )}
      {hayFiltros(f) && (
        <button type="button" className="sec" onClick={() => onChange(FILTROS_INICIALES)}>
          Limpiar
        </button>
      )}
    </div>
  );
}
