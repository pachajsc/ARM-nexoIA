'use client';

import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { etapaDe, ordenarProspectos } from '@/lib/prospectos';
import { diaMes } from '@/lib/format';
import { ETAPAS_PROSPECTO, type EtapaProspecto, type Prospecto } from '@/lib/types';
import MenuMoverA from './MenuMoverA';
import CopiarMensaje from './CopiarMensaje';
import OrigenChip from './OrigenChip';

const POR_COLUMNA = 15;
const DESTINOS = [...ETAPAS_PROSPECTO, 'Descartado'] as const;
type Destino = (typeof DESTINOS)[number];

const AYUDA: Record<EtapaProspecto, string> = {
  Pendiente: 'Todavía no les escribiste',
  Contactado: 'Ya les mandaste el primer mensaje',
  Respondió: 'Contestaron: pasalos a tus leads',
};

interface Props {
  prospectos: Prospecto[];
  /** Cuántos quedaron afuera del tablero (Cliente o Descartado). */
  ocultos: number;
  pasando: Set<number>;
  onMover: (p: Prospecto, destino: Destino) => void;
  onPasarALead: (p: Prospecto) => void;
  onVerLead: (contactoId: number) => void;
}

const idDe = (p: Prospecto) => `p:${p.id}`;

export default function TableroProspectos({ prospectos, ocultos, pasando, onMover, onPasarALead, onVerLead }: Props) {
  const [abierta, setAbierta] = useState(true);
  const [activo, setActivo] = useState<Prospecto | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const columnas = useMemo(
    () =>
      ETAPAS_PROSPECTO.map(
        (etapa) => [etapa, ordenarProspectos(prospectos.filter((p) => etapaDe(p) === etapa))] as const,
      ),
    [prospectos],
  );
  const total = columnas.reduce((n, [, l]) => n + l.length, 0);

  const buscar = (id: UniqueIdentifier) => prospectos.find((p) => idDe(p) === id);

  function alEmpezar(e: DragStartEvent) {
    setActivo(buscar(e.active.id) ?? null);
  }

  function alSoltar(e: DragEndEvent) {
    setActivo(null);
    const p = buscar(e.active.id);
    const over = e.over?.id;
    if (!p || typeof over !== 'string' || !over.startsWith('pcol:')) return;
    const destino = over.slice(5) as EtapaProspecto;
    if (destino !== etapaDe(p)) onMover(p, destino);
  }

  return (
    <section className="prospeccion" aria-label="Prospección">
      <div className="seccion-titulo">
        <button
          type="button"
          className="plegar"
          aria-expanded={abierta}
          onClick={() => setAbierta((a) => !a)}
        >
          <span aria-hidden="true">{abierta ? '▾' : '▸'}</span> Prospección <span className="cuenta">{total}</span>
        </button>
        <small>
          Negocios que contactaste vos. Cuando responden, pasan a tus leads con su origen.
          {ocultos === 1 && ' Hay 1 descartado o cliente que no se muestra.'}
          {ocultos > 1 && ` Hay ${ocultos} descartados o clientes que no se muestran.`}
        </small>
      </div>

      {abierta && (
        <DndContext
          id="tablero-prospectos"
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={alEmpezar}
          onDragEnd={alSoltar}
          onDragCancel={() => setActivo(null)}
        >
          <div className={`board board-prospectos${activo ? ' arrastrando' : ''}`}>
            {columnas.map(([etapa, lista]) => (
              <Columna
                key={etapa}
                etapa={etapa}
                lista={lista}
                pasando={pasando}
                onMover={onMover}
                onPasarALead={onPasarALead}
                onVerLead={onVerLead}
              />
            ))}
          </div>
          <DragOverlay>{activo ? <Tarjeta p={activo} overlay /> : null}</DragOverlay>
        </DndContext>
      )}
    </section>
  );
}

function Columna({
  etapa,
  lista,
  pasando,
  onMover,
  onPasarALead,
  onVerLead,
}: {
  etapa: EtapaProspecto;
  lista: Prospecto[];
  pasando: Set<number>;
  onMover: Props['onMover'];
  onPasarALead: Props['onPasarALead'];
  onVerLead: Props['onVerLead'];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `pcol:${etapa}` });
  const [limite, setLimite] = useState(POR_COLUMNA);
  const visibles = lista.slice(0, limite);

  return (
    <section ref={setNodeRef} className={`col col-prospecto${isOver ? ' sobre' : ''}`} aria-label={`${etapa}: ${lista.length}`}>
      <h2 title={AYUDA[etapa]}>
        {etapa}
        <span>{lista.length}</span>
      </h2>
      {lista.length === 0 && <p className="empty">{AYUDA[etapa]}</p>}
      {visibles.map((p) => (
        <TarjetaArrastrable
          key={p.id}
          p={p}
          pasando={pasando.has(p.id)}
          onMover={onMover}
          onPasarALead={onPasarALead}
          onVerLead={onVerLead}
        />
      ))}
      {lista.length > limite && (
        <button type="button" className="sec ver-mas" onClick={() => setLimite((l) => l + POR_COLUMNA)}>
          Ver {Math.min(POR_COLUMNA, lista.length - limite)} más ({lista.length - limite} restantes)
        </button>
      )}
    </section>
  );
}

function TarjetaArrastrable(props: {
  p: Prospecto;
  pasando: boolean;
  onMover: Props['onMover'];
  onPasarALead: Props['onPasarALead'];
  onVerLead: Props['onVerLead'];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({
    id: idDe(props.p),
  });
  return (
    <Tarjeta
      {...props}
      raizRef={setNodeRef}
      activadorRef={setActivatorNodeRef}
      activadorProps={{ ...attributes, ...listeners }}
      arrastrando={isDragging}
      style={{ transform: CSS.Translate.toString(transform) }}
    />
  );
}

function Tarjeta({
  p,
  pasando,
  overlay,
  arrastrando,
  raizRef,
  activadorRef,
  activadorProps,
  style,
  onMover,
  onPasarALead,
  onVerLead,
}: {
  p: Prospecto;
  pasando?: boolean;
  overlay?: boolean;
  arrastrando?: boolean;
  raizRef?: (el: HTMLElement | null) => void;
  activadorRef?: (el: HTMLElement | null) => void;
  activadorProps?: Record<string, unknown>;
  style?: React.CSSProperties;
  onMover?: Props['onMover'];
  onPasarALead?: Props['onPasarALead'];
  onVerLead?: Props['onVerLead'];
}) {
  const etapa = etapaDe(p) ?? 'Pendiente';
  const tel = (p.telefono ?? '').replace(/\D/g, '');
  const detalle = [p.rubro, p.zona].filter(Boolean).join(' · ');
  const clases = ['card', 'card-prospecto', arrastrando && 'fantasma', overlay && 'overlay'].filter(Boolean).join(' ');

  return (
    <article ref={raizRef} style={style} className={clases}>
      <div
        ref={activadorRef}
        className="card-main"
        {...activadorProps}
        aria-roledescription="tarjeta arrastrable"
        aria-label={`${p.nombre}, prospecto en ${etapa}`}
      >
        <span className="name">{p.nombre}</span>
        {detalle && <span className="meta">{detalle}</span>}
        <span className="card-pie">
          <OrigenChip origen={p.origen} />
          {p.estado === 'Tiene web' && <span className="chip">Tiene web</span>}
          {p.fecha_contacto && etapa !== 'Pendiente' && (
            <span className="chip" title="Fecha del primer mensaje">
              Contactado {diaMes(p.fecha_contacto)}
            </span>
          )}
          {p.respondio_at && <span className="chip auto respondio">Respondió {diaMes(p.respondio_at)}</span>}
        </span>
      </div>
      {!overlay && p.mensaje?.trim() && <CopiarMensaje texto={p.mensaje.trim()} />}
      {!overlay && (
        <div className="card-acciones">
          {tel && (
            <a className="tel" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          )}
          {p.contacto_id != null ? (
            <button type="button" className="sec mini" onClick={() => onVerLead?.(p.contacto_id!)}>
              Ver lead
            </button>
          ) : (
            etapa === 'Respondió' && (
              <button
                type="button"
                className="mini"
                disabled={pasando || !tel}
                title={tel ? undefined : 'No tiene teléfono cargado'}
                onClick={() => onPasarALead?.(p)}
              >
                {pasando ? 'Pasando…' : 'Pasar a leads'}
              </button>
            )
          )}
        </div>
      )}
      {!overlay && onMover && (
        <MenuMoverA<Destino>
          nombre={p.nombre}
          estadoActual={etapa}
          opciones={DESTINOS}
          onElegir={(d) => onMover(p, d)}
        />
      )}
    </article>
  );
}
