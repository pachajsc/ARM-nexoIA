'use client';

import { FILTROS_INICIALES, type Filtros } from '@/lib/contactos';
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

/**
 * Una sola barra de filtros: la búsqueda y los campos en la misma fila, siempre a la vista,
 * y un único botón para limpiar. En el celular los campos quedan en una fila deslizable.
 */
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
  const conAsignado = otros.length > 0 && !soloProspectos;

  // Lo que se ve en esta solapa. "Limpiar" solo se activa si algo de esto está puesto.
  const activos = [
    f.busqueda.trim(),
    f.origen,
    ...(soloProspectos ? [] : [f.temperatura, f.seguimiento, conAsignado ? f.asignado : '']),
    conEstado ? f.estado : '',
  ].filter(Boolean).length;

  const clase = (v: string) => (v ? 'filtro-campo con-valor' : 'filtro-campo');

  return (
    <div className="filtros" role="search">
      <input
        type="search"
        className="filtro-busqueda"
        placeholder={soloProspectos ? 'Buscar nombre, teléfono, rubro o zona' : 'Buscar nombre, teléfono o interés'}
        aria-label="Buscar"
        value={f.busqueda}
        onChange={(e) => set('busqueda', e.target.value)}
      />

      <div className="filtros-campos">
        <select
          className={clase(f.origen)}
          aria-label="Filtrar por origen"
          value={f.origen}
          onChange={(e) => set('origen', e.target.value)}
        >
          <option value="">Origen: todos</option>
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
              className={clase(f.temperatura)}
              aria-label="Filtrar por temperatura"
              value={f.temperatura}
              onChange={(e) => set('temperatura', e.target.value as Filtros['temperatura'])}
            >
              <option value="">Temperatura: todas</option>
              <option value="caliente">Calientes</option>
              <option value="tibio">Tibios</option>
              <option value="frio">Fríos</option>
            </select>
            <select
              className={clase(f.seguimiento)}
              aria-label="Filtrar por seguimiento"
              value={f.seguimiento}
              onChange={(e) => set('seguimiento', e.target.value as Filtros['seguimiento'])}
            >
              <option value="">Seguimiento: todos</option>
              <option value="vencidos">Vencidos</option>
              <option value="hoy">Para hoy</option>
              <option value="semana">Próximos 7 días</option>
              <option value="pendientes">Pendientes</option>
              <option value="reaparecieron">Volvieron a escribir</option>
            </select>
          </>
        )}

        {conAsignado && (
          <select
            className={clase(f.asignado)}
            aria-label="Filtrar por asignado"
            value={f.asignado}
            onChange={(e) => set('asignado', e.target.value)}
          >
            <option value="">Asignado: todos</option>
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
            className={clase(f.estado)}
            aria-label="Filtrar por estado"
            value={f.estado}
            onChange={(e) => set('estado', e.target.value as Filtros['estado'])}
          >
            <option value="">Estado: todos</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          className="sec filtros-limpiar"
          disabled={activos === 0}
          onClick={() => onChange(FILTROS_INICIALES)}
        >
          Limpiar{activos ? ` (${activos})` : ''}
        </button>
      </div>
    </div>
  );
}
