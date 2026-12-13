'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ESTADOS, type Estado } from '@/lib/types';
import { IconoMas } from './Iconos';

interface Props<T extends string> {
  nombre: string;
  estadoActual: T;
  onElegir: (estado: T) => void;
  /** Destinos posibles. Por defecto, los estados de los contactos. */
  opciones?: readonly T[];
}

/** Alternativa al arrastre: botón "⋯" con un menú de estados o etapas (teclado y pantallas chicas). */
export default function MenuMoverA<T extends string = Estado>({
  nombre,
  estadoActual,
  onElegir,
  opciones = ESTADOS as unknown as readonly T[],
}: Props<T>) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!abierto) return;
    raiz.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const fuera = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, [abierto]);

  function cerrar(devolverFoco = true) {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!abierto) return;
    const items = [...(raiz.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cerrar();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      cerrar(false);
    }
  }

  return (
    <div className="mover" ref={raiz} onKeyDown={onKeyDown}>
      <button
        ref={boton}
        type="button"
        className="mover-btn"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? menuId : undefined}
        aria-label={`Mover a ${nombre} a otro estado`}
        title="Mover a…"
        onClick={() => setAbierto((a) => !a)}
      >
        <IconoMas size={18} />
      </button>
      {abierto && (
        <ul className="menu" role="menu" id={menuId} aria-label="Mover a…">
          {opciones.filter((e) => e !== estadoActual).map((e) => (
            <li key={e} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  cerrar();
                  onElegir(e);
                }}
              >
                {e}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
