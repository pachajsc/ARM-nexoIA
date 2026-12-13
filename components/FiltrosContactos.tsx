'use client';

import { useState } from 'react';
import { FILTROS_INICIALES, hayFiltros, type Filtros } from '@/lib/contactos';
import { ESTADOS, type Miembro } from '@/lib/types';

interface Props {
  filtros: Filtros;
  onChange: (f: Filtros) => void;
  miembros: Miembro[];
  /** Orígenes que existen entre los contactos y prospectos (Google Maps, Instagram…). */
  origenes: string[];
  userId: string;
  /** El filtro por estado solo tiene sentido en la grilla (el tablero ya separa por etapa). */
  conEstado: boolean;
  /** En Prospección solo aplican la búsqueda y el origen. */
  soloProspectos?: boolean;
}

/** Búsqueda siempre a la vista; el resto de los filtros, detrás del botón "Filtros". */
export default function FiltrosContactos({
  filtros: f,
  onChange,
  miembros,
  origenes,
  userId,
  conEstado,
  soloProspectos = false,
}: Props) {
  const set = <K extends keyof Filtros>(k: K, v: Filtros[K]) => onChange({ ...f, [k]: v });
  const otros = miembros.filter((m) => m.user_id !== userId);
  const activos = (
    soloProspectos
      ? [f.origen]
      : [f.origen, f.temperatura, f.seguimiento, f.asignado, conEstado ? f.estado : '']
  ).filter(Boolean).length;
  const [abiertos, setAbiertos] = useState(activos > 0);

  return (
    <div className="filtros" role="search">
      <input
        type="search"
        className="filtro-busqueda"
        placeholder={soloProspectos ? 'Buscar por nombre, teléfono, rubro o zona…' : 'Buscar por nombre, teléfono o interés…'}
        aria-label="Buscar"
        value={f.busqueda}
        onChange={(e) => set('busqueda', e.target.value)}
      />
      <button
        type="button"
        className={`sec boton-filtros${activos ? ' con-filtros' : ''}`}
        aria-expanded={abiertos}
        onClick={() => setAbiertos((a) => !a)}
      >
        Filtros{activos ? ` (${activos})` : ''}
      </button>
      {hayFiltros(f) && (
        <button type="button" className="sec" onClick={() => onChange(FILTROS_INICIALES)}>
          Limpiar
        </button>
      )}

      {abiertos && (
        <div className="filtros-extra">
          <select aria-label="Filtrar por origen" value={f.origen} onChange={(e) => set('origen', e.target.value)}>
            <option value="">Todos los orígenes</option>
            {origenes.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            <option value="sin">Sin origen</option>
          </select>
          {!soloProspectos && (
            <>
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
                <option value="reaparecieron">Volvieron a escribir</option>
              </select>
            </>
          )}
          {otros.length > 0 && !soloProspectos && (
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
          )}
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
        </div>
      )}
    </div>
  );
}
