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
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { AYUDA_ETAPA, ETAPAS, nombreItem, ordenarItems, type Etapa, type Item, type Lugar } from '@/lib/embudo';
import TarjetaEmbudo, { type AccionesTarjeta } from './TarjetaEmbudo';

const POR_COLUMNA = 15;

interface Props extends AccionesTarjeta {
  items: Item[];
  ahora: number;
  recientes: Set<string>;
  ocupados: Set<string>;
}

const INSTRUCCIONES =
  'Para mover la tarjeta apretá la barra espaciadora, usá las flechas para cambiar de columna y ' +
  'apretá espacio para soltarla. Escape cancela. Enter abre la ficha.';

/** Tablero único de 4 etapas, con "Por contactar" arriba y "Descartados" abajo, plegados. */
export default function Embudo({ items, ahora, recientes, ocupados, onAbrir, onMover }: Props) {
  const [activo, setActivo] = useState<Item | null>(null);
  // En el celular se ve una etapa por vez (pestañas). Arranca en Respondió: es lo que hay que atender.
  const [etapaMovil, setEtapaMovil] = useState<Etapa>('Respondió');

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );

  const porLugar = useMemo(() => {
    const m = new Map<Lugar, Item[]>();
    for (const i of items) m.set(i.lugar, [...(m.get(i.lugar) ?? []), i]);
    for (const [k, v] of m) m.set(k, ordenarItems(v));
    return m;
  }, [items]);
  const lista = (l: Lugar) => porLugar.get(l) ?? [];

  const buscar = (id: UniqueIdentifier) => items.find((i) => i.id === id);
  const nombre = (id: UniqueIdentifier) => {
    const i = buscar(id);
    return i ? nombreItem(i) : 'la tarjeta';
  };
  const destino = (id: UniqueIdentifier | undefined) =>
    typeof id === 'string' && id.startsWith('col:') ? (id.slice(4) as Etapa) : null;

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Agarraste a ${nombre(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nombre(active.id)} está sobre ${destino(over.id)}.` : `${nombre(active.id)} no está sobre ninguna columna.`,
    onDragEnd: ({ active, over }) =>
      over ? `Soltaste a ${nombre(active.id)} en ${destino(over.id)}.` : `Soltaste a ${nombre(active.id)}.`,
    onDragCancel: ({ active }) => `Cancelaste el movimiento de ${nombre(active.id)}.`,
  };

  function alEmpezar(e: DragStartEvent) {
    setActivo(buscar(e.active.id) ?? null);
  }

  function alSoltar(e: DragEndEvent) {
    setActivo(null);
    const i = buscar(e.active.id);
    const d = destino(e.over?.id);
    if (i && d && d !== i.lugar) onMover(i, d);
  }

  const comunes = { ahora, recientes, ocupados, onAbrir, onMover };

  return (
    <div className="embudo">
      <Lista titulo="Por contactar" ayuda="Negocios a los que todavía no les escribiste" items={lista('Por contactar')} {...comunes} />

      <div className="embudo-tabs" role="tablist" aria-label="Etapas">
        {ETAPAS.map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            aria-selected={etapaMovil === e}
            className={etapaMovil === e ? 'activa' : undefined}
            onClick={() => setEtapaMovil(e)}
          >
            {e}
            <span>{lista(e).length}</span>
          </button>
        ))}
      </div>

      <DndContext
        id="embudo"
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={alEmpezar}
        onDragEnd={alSoltar}
        onDragCancel={() => setActivo(null)}
        accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCCIONES } }}
      >
        <main className={`board board-embudo${activo ? ' arrastrando' : ''}`}>
          {ETAPAS.map((e) => (
            <Columna key={e} etapa={e} lista={lista(e)} activaMovil={etapaMovil === e} {...comunes} />
          ))}
        </main>
        <DragOverlay>
          {activo ? (
            <TarjetaEmbudo item={activo} ahora={ahora} onAbrir={() => {}} onMover={() => {}} overlay />
          ) : null}
        </DragOverlay>
      </DndContext>

      <Lista titulo="Descartados" ayuda="Dijeron que no o dejaron de contestar" items={lista('Descartado')} {...comunes} />
    </div>
  );
}

type Comunes = Omit<Props, 'items'>;

function Columna({ etapa, lista, activaMovil, ...comunes }: Comunes & { etapa: Etapa; lista: Item[]; activaMovil: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${etapa}` });
  const [limite, setLimite] = useState(POR_COLUMNA);
  const visibles = lista.slice(0, limite);

  return (
    <section
      ref={setNodeRef}
      className={['col', isOver && 'sobre', activaMovil && 'activa'].filter(Boolean).join(' ')}
      aria-label={`${etapa}: ${lista.length}`}
    >
      <h2>
        {etapa}
        <span>{lista.length}</span>
      </h2>
      <p className="col-ayuda">{AYUDA_ETAPA[etapa]}</p>
      {lista.length === 0 && <p className="empty">Nadie por ahora</p>}
      {visibles.map((i) => (
        <Arrastrable key={i.id} item={i} {...comunes} />
      ))}
      {lista.length > limite && (
        <button type="button" className="sec ver-mas" onClick={() => setLimite((l) => l + POR_COLUMNA)}>
          Ver {Math.min(POR_COLUMNA, lista.length - limite)} más ({lista.length - limite} restantes)
        </button>
      )}
    </section>
  );
}

function Arrastrable({ item, ahora, recientes, ocupados, onAbrir, onMover }: Comunes & { item: Item }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } = useDraggable({ id: item.id });
  return (
    <TarjetaEmbudo
      item={item}
      ahora={ahora}
      nuevo={recientes.has(item.id)}
      ocupado={ocupados.has(item.id)}
      onAbrir={onAbrir}
      onMover={onMover}
      raizRef={setNodeRef}
      activadorRef={setActivatorNodeRef}
      activadorProps={{ ...attributes, ...listeners }}
      arrastrando={isDragging}
      style={{ transform: CSS.Translate.toString(transform) }}
    />
  );
}

/** Lista plegada (sin arrastre: se mueve con "⋯" o con los botones de la tarjeta). */
function Lista({ titulo, ayuda, items, ...comunes }: Comunes & { titulo: string; ayuda: string; items: Item[] }) {
  const [abierta, setAbierta] = useState(false);
  const [limite, setLimite] = useState(POR_COLUMNA);
  if (items.length === 0) return null;

  return (
    <section className="lista-plegada" aria-label={`${titulo}: ${items.length}`}>
      <button type="button" className="plegar" aria-expanded={abierta} onClick={() => setAbierta((a) => !a)}>
        <span aria-hidden="true">{abierta ? '▾' : '▸'}</span> {titulo} <span className="cuenta">{items.length}</span>
        <small>{ayuda}</small>
      </button>
      {abierta && (
        <div className="lista-grid">
          {items.slice(0, limite).map((i) => (
            <TarjetaEmbudo
              key={i.id}
              item={i}
              ahora={comunes.ahora}
              ocupado={comunes.ocupados.has(i.id)}
              onAbrir={comunes.onAbrir}
              onMover={comunes.onMover}
            />
          ))}
          {items.length > limite && (
            <button type="button" className="sec ver-mas" onClick={() => setLimite((l) => l + POR_COLUMNA)}>
              Ver {Math.min(POR_COLUMNA, items.length - limite)} más ({items.length - limite} restantes)
            </button>
          )}
        </div>
      )}
    </section>
  );
}
