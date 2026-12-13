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
import { dinero } from '@/lib/format';
import { nombreItem, ordenarItems, type Item, type Lugar } from '@/lib/embudo';
import TarjetaEmbudo, { type AccionesTarjeta } from './TarjetaEmbudo';
import { IconoChevron } from './Iconos';

const POR_COLUMNA = 15;

interface Props extends AccionesTarjeta {
  /** Identifica el tablero (una solapa): separa el arrastre de cada una. */
  id: string;
  items: Item[];
  columnas: Lugar[];
  ayuda: Partial<Record<Lugar, string>>;
  /** Etapa que se ve primero en el celular. */
  inicialMovil: Lugar;
  ayudaDescartados: string;
  ahora: number;
  recientes: Set<string>;
  ocupados: Set<string>;
}

const INSTRUCCIONES =
  'Para mover la tarjeta apretá la barra espaciadora, usá las flechas para cambiar de columna y ' +
  'apretá espacio para soltarla. Escape cancela. Enter abre la ficha.';

/** Clase de color de cada etapa (borde de la columna, punto del título y pestaña del celular). */
export const claseEtapa = (l: Lugar) =>
  `et-${l.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')}`;

/** Tablero de una solapa: sus columnas y, al final, "Descartados" plegado. */
export default function Embudo({
  id,
  items,
  columnas,
  ayuda,
  inicialMovil,
  ayudaDescartados,
  ahora,
  recientes,
  ocupados,
  onAbrir,
  onMover,
}: Props) {
  const [activo, setActivo] = useState<Item | null>(null);
  // En el celular se ve una etapa por vez (pestañas).
  const [etapaMovil, setEtapaMovil] = useState<Lugar>(inicialMovil);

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

  const buscar = (uid: UniqueIdentifier) => items.find((i) => i.id === uid);
  const nombre = (uid: UniqueIdentifier) => {
    const i = buscar(uid);
    return i ? nombreItem(i) : 'la tarjeta';
  };
  const destino = (uid: UniqueIdentifier | undefined) =>
    typeof uid === 'string' && uid.startsWith('col:') ? (uid.slice(4) as Lugar) : null;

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
      <div className="embudo-tabs" role="tablist" aria-label="Etapas">
        {columnas.map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            aria-selected={etapaMovil === e}
            className={[claseEtapa(e), etapaMovil === e && 'activa'].filter(Boolean).join(' ')}
            onClick={() => setEtapaMovil(e)}
          >
            {e}
            <span>{lista(e).length}</span>
          </button>
        ))}
      </div>

      <DndContext
        id={`embudo-${id}`}
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={alEmpezar}
        onDragEnd={alSoltar}
        onDragCancel={() => setActivo(null)}
        accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCCIONES } }}
      >
        <main className={`board board-embudo cols-${columnas.length}${activo ? ' arrastrando' : ''}`}>
          {columnas.map((e) => (
            <Columna
              key={e}
              lugar={e}
              ayuda={ayuda[e]}
              lista={lista(e)}
              activaMovil={etapaMovil === e}
              {...comunes}
            />
          ))}
        </main>
        <DragOverlay>
          {activo ? (
            <TarjetaEmbudo item={activo} ahora={ahora} onAbrir={() => {}} onMover={() => {}} overlay />
          ) : null}
        </DragOverlay>
      </DndContext>

      <Lista titulo="Descartados" ayuda={ayudaDescartados} items={lista('Descartado')} {...comunes} />
    </div>
  );
}

type Comunes = Pick<Props, 'ahora' | 'recientes' | 'ocupados' | 'onAbrir' | 'onMover'>;

/** Suma de valores de los leads de la columna, por moneda (como el total por etapa de Pipedrive). */
function totalColumna(lista: Item[]): string | null {
  const porMoneda = new Map<string, number>();
  for (const i of lista) {
    if (i.tipo !== 'lead' || i.c.valor == null) continue;
    porMoneda.set(i.c.moneda, (porMoneda.get(i.c.moneda) ?? 0) + Number(i.c.valor));
  }
  if (porMoneda.size === 0) return null;
  return [...porMoneda].map(([m, v]) => dinero(v, m)).join(' + ');
}

function Columna({
  lugar,
  ayuda,
  lista,
  activaMovil,
  ...comunes
}: Comunes & { lugar: Lugar; ayuda?: string; lista: Item[]; activaMovil: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${lugar}` });
  const [limite, setLimite] = useState(POR_COLUMNA);
  const visibles = lista.slice(0, limite);
  const total = totalColumna(lista);

  return (
    <section
      ref={setNodeRef}
      className={['col', claseEtapa(lugar), isOver && 'sobre', activaMovil && 'activa'].filter(Boolean).join(' ')}
      aria-label={`${lugar}: ${lista.length}`}
    >
      <header className="col-head">
        <h2>
          <span className="col-punto" aria-hidden="true" />
          {lugar}
          <span className="col-cuenta">{lista.length}</span>
        </h2>
        {total && <span className="col-total">{total}</span>}
      </header>
      {ayuda && <p className="col-ayuda">{ayuda}</p>}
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
        <IconoChevron size={16} abajo={abierta} /> {titulo} <span className="cuenta">{items.length}</span>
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
