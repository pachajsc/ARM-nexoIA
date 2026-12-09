'use client';

import { useEffect, useRef, useState } from 'react';
import { fecha } from '@/lib/format';
import { ESTADOS, type Contacto, type Estado } from '@/lib/types';

interface Props {
  contacto: Contacto;
  onClose: () => void;
  onGuardar: (estado: Estado, notas: string) => Promise<void>;
}

export default function ContactoDialog({ contacto: c, onClose, onGuardar }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [estado, setEstado] = useState<Estado>(c.estado ?? 'Nuevo');
  const [notas, setNotas] = useState(c.notas ?? '');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const tel = (c.telefono ?? '').replace(/\D/g, '');
  const respuestas = c.respuestas && typeof c.respuestas === 'object' ? Object.entries(c.respuestas) : [];

  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose}>
      <h2>{c.nombre || 'Sin nombre'}</h2>
      <dl>
        <dt>WhatsApp</dt>
        <dd>
          {tel ? (
            <a className="wa" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer">
              💬 {c.telefono}
            </a>
          ) : (
            '—'
          )}
        </dd>
        <dt>Email</dt>
        <dd>{c.email || '—'}</dd>
        <dt>Interés</dt>
        <dd>{c.interes || '—'}</dd>
        <dt>Puntaje</dt>
        <dd>
          {c.puntaje ?? '—'} / 100 {c.temperatura ? `(${c.temperatura})` : ''}
        </dd>
        <dt>Resumen IA</dt>
        <dd>{c.resumen || '—'}</dd>
        <dt>Próximo paso</dt>
        <dd>{c.proximo_paso || '—'}</dd>
        <dt>Respuestas</dt>
        <dd>
          {respuestas.length
            ? respuestas.map(([k, v]) => (
                <div key={k}>
                  • {k}: {String(v)}
                </div>
              ))
            : '—'}
        </dd>
        <dt>Último msj</dt>
        <dd>{c.ultimo_mensaje || '—'}</dd>
        <dt>Actividad</dt>
        <dd>{fecha(c.ultima_interaccion)}</dd>
      </dl>

      <label>
        Estado
        <select value={estado} onChange={(e) => setEstado(e.target.value as Estado)}>
          {ESTADOS.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      </label>
      <label>
        Notas internas
        <textarea value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>

      <div className="actions">
        <button
          disabled={guardando}
          onClick={async () => {
            setGuardando(true);
            await onGuardar(estado, notas);
            setGuardando(false);
          }}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="sec" onClick={() => ref.current?.close()}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
