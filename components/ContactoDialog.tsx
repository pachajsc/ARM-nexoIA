'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { lugarDeContacto } from '@/lib/embudo';
import { origenCorto } from '@/lib/prospectos';
import { type CambiosContacto, type Contacto, type Miembro } from '@/lib/types';
import FichaActividad from './FichaActividad';
import FichaConversacion from './FichaConversacion';
import FichaDatos from './FichaDatos';
import type { Avisar } from './Toast';

const PESTANAS = [
  { id: 'datos', texto: 'Resumen' },
  { id: 'conversacion', texto: 'Conversación' },
  { id: 'actividad', texto: 'Actividad' },
] as const;
type Pestana = (typeof PESTANAS)[number]['id'];

interface Props {
  contacto: Contacto;
  supabase: SupabaseClient;
  userId: string;
  miembros: Miembro[];
  emailDe: Map<string, string>;
  avisar: Avisar;
  onClose: () => void;
  onGuardar: (cambios: CambiosContacto) => Promise<boolean>;
  onEliminar: () => Promise<boolean>;
}

export default function ContactoDialog({
  contacto: c,
  supabase,
  userId,
  miembros,
  emailDe,
  avisar,
  onClose,
  onGuardar,
  onEliminar,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pestana, setPestana] = useState<Pestana>('datos');
  const base = useId();
  const [eliminando, setEliminando] = useState(false);

  async function eliminar() {
    if (!window.confirm(`¿Eliminar a ${c.nombre || 'este contacto'}? No se puede deshacer`)) return;
    setEliminando(true);
    const ok = await onEliminar();
    // Si salió bien, Panel ya cerró la ficha (se desmonta); si falló, se puede reintentar.
    if (!ok) setEliminando(false);
  }

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  // Tabs accesibles: flechas izquierda/derecha, Home y End.
  function onKeyDownTabs(e: React.KeyboardEvent) {
    const i = PESTANAS.findIndex((p) => p.id === pestana);
    let j = i;
    if (e.key === 'ArrowRight') j = (i + 1) % PESTANAS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + PESTANAS.length) % PESTANAS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = PESTANAS.length - 1;
    else return;
    e.preventDefault();
    setPestana(PESTANAS[j].id);
    document.getElementById(`${base}-tab-${PESTANAS[j].id}`)?.focus();
  }

  return (
    <dialog ref={ref} className="ficha" onClose={onClose} aria-labelledby={`${base}-titulo`}>
      <header className="ficha-head">
        <div>
          <h2 id={`${base}-titulo`}>{c.nombre || 'Sin nombre'}</h2>
          <small>
            {lugarDeContacto(c)}
            {c.interes ? ` · ${c.interes}` : ''}
            {origenCorto(c.origen) ? ` · ${origenCorto(c.origen)}` : ''}
          </small>
        </div>
        <button type="button" className="cerrar" aria-label="Cerrar ficha" onClick={() => ref.current?.close()}>
          ×
        </button>
      </header>

      <div className="tabs" role="tablist" aria-label="Secciones de la ficha" onKeyDown={onKeyDownTabs}>
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            id={`${base}-tab-${p.id}`}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            aria-controls={`${base}-panel-${p.id}`}
            tabIndex={pestana === p.id ? 0 : -1}
            onClick={() => setPestana(p.id)}
          >
            {p.texto}
          </button>
        ))}
      </div>

      {/* Los tres paneles quedan montados: así Conversación y Actividad siguen en vivo. */}
      <div role="tabpanel" id={`${base}-panel-datos`} aria-labelledby={`${base}-tab-datos`} hidden={pestana !== 'datos'}>
        <FichaDatos contacto={c} miembros={miembros} onGuardar={onGuardar} />
        <div className="ficha-peligro">
          <button type="button" className="peligro" disabled={eliminando} onClick={eliminar}>
            {eliminando ? 'Eliminando…' : 'Eliminar contacto'}
          </button>
        </div>
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel-conversacion`}
        aria-labelledby={`${base}-tab-conversacion`}
        hidden={pestana !== 'conversacion'}
      >
        <FichaConversacion contacto={c} supabase={supabase} visible={pestana === 'conversacion'} />
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel-actividad`}
        aria-labelledby={`${base}-tab-actividad`}
        hidden={pestana !== 'actividad'}
      >
        <FichaActividad contacto={c} supabase={supabase} userId={userId} emailDe={emailDe} avisar={avisar} />
      </div>
    </dialog>
  );
}
