'use client';

import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Contacto, Estado } from '@/lib/types';
import TarjetaContacto from './TarjetaContacto';

interface Props {
  estado: Estado;
  lista: Contacto[];
  ahora: number;
  recientes: Set<number>;
  emailDe: Map<string, string>;
  onAbrir: (c: Contacto) => void;
  onMover: (c: Contacto, estado: Estado) => void;
}

export default function TableroColumna({ estado, lista, ahora, recientes, emailDe, onAbrir, onMover }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${estado}` });

  return (
    <section ref={setNodeRef} className={`col${isOver ? ' sobre' : ''}`} aria-label={`${estado}: ${lista.length}`}>
      <h2>
        {estado}
        <span>{lista.length}</span>
      </h2>
      <SortableContext items={lista.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        {lista.length === 0 && <p className="empty">Sin contactos</p>}
        {lista.map((c) => (
          <TarjetaContacto
            key={c.id}
            contacto={c}
            ahora={ahora}
            nuevo={recientes.has(c.id)}
            emailDe={emailDe}
            onAbrir={onAbrir}
            onMover={onMover}
          />
        ))}
      </SortableContext>
    </section>
  );
}
