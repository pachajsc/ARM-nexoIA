'use client';

import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { ordenarParaTablero } from '@/lib/contactos';
import { ESTADOS, type Contacto, type Estado } from '@/lib/types';
import TableroColumna from './TableroColumna';
import { TarjetaVista } from './TarjetaContacto';

interface Props {
  contactos: Contacto[];
  ahora: number;
  recientes: Set<number>;
  emailDe: Map<string, string>;
  onAbrir: (c: Contacto) => void;
  onMover: (c: Contacto, estado: Estado) => void;
}

const INSTRUCCIONES =
  'Para mover el contacto apretá la barra espaciadora, usá las flechas para cambiar de columna y ' +
  'apretá espacio para soltarlo. Escape cancela. Enter abre la ficha.';

export default function Tablero({ contactos, ahora, recientes, emailDe, onAbrir, onMover }: Props) {
  const [activo, setActivo] = useState<Contacto | null>(null);

  const sensors = useSensors(
    // Mouse: arranca al mover unos píxeles, así un clic simple abre la ficha.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Touch: long press para no romper el scroll del celular.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  const columnas = useMemo(
    () => ESTADOS.map((e) => [e, ordenarParaTablero(contactos.filter((c) => c.estado === e), ahora)] as const),
    [contactos, ahora],
  );

  const buscar = (id: UniqueIdentifier) => contactos.find((c) => c.id === id);
  const nombre = (id: UniqueIdentifier) => buscar(id)?.nombre || 'el contacto';

  /** El destino puede ser la columna o una tarjeta que ya está en esa columna. */
  function estadoDestino(id: UniqueIdentifier | undefined): Estado | null {
    if (id == null) return null;
    if (typeof id === 'string' && id.startsWith('col:')) return id.slice(4) as Estado;
    return buscar(id)?.estado ?? null;
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Agarraste a ${nombre(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nombre(active.id)} está sobre ${estadoDestino(over.id)}.` : `${nombre(active.id)} no está sobre ninguna columna.`,
    onDragEnd: ({ active, over }) =>
      over ? `Soltaste a ${nombre(active.id)} en ${estadoDestino(over.id)}.` : `Soltaste a ${nombre(active.id)}.`,
    onDragCancel: ({ active }) => `Cancelaste el movimiento de ${nombre(active.id)}.`,
  };

  function alEmpezar(e: DragStartEvent) {
    setActivo(buscar(e.active.id) ?? null);
  }

  function alSoltar(e: DragEndEvent) {
    setActivo(null);
    const c = buscar(e.active.id);
    const destino = estadoDestino(e.over?.id);
    if (c && destino && destino !== c.estado) onMover(c, destino);
  }

  return (
    <DndContext
      id="tablero"
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={alEmpezar}
      onDragEnd={alSoltar}
      onDragCancel={() => setActivo(null)}
      accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCCIONES } }}
    >
      <main className={`board${activo ? ' arrastrando' : ''}`}>
        {columnas.map(([estado, lista]) => (
          <TableroColumna
            key={estado}
            estado={estado}
            lista={lista}
            ahora={ahora}
            recientes={recientes}
            emailDe={emailDe}
            onAbrir={onAbrir}
            onMover={onMover}
          />
        ))}
      </main>
      <DragOverlay>
        {activo ? (
          <TarjetaVista contacto={activo} ahora={ahora} emailDe={emailDe} onAbrir={() => {}} onMover={() => {}} overlay />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
