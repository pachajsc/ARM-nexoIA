'use client';

import { useEffect, useRef, useState } from 'react';
import { MOTIVOS_PERDIDA } from '@/lib/types';

const SUGERIDOS: readonly string[] = MOTIVOS_PERDIDA.filter((m) => m !== 'Otro');

/** Chips con los motivos sugeridos; "Otro" abre un campo de texto libre. */
export function SelectorMotivo({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  const [otro, setOtro] = useState(valor !== '' && !SUGERIDOS.includes(valor));

  return (
    <fieldset className="motivos">
      <legend>Motivo de pérdida *</legend>
      <div className="opciones">
        {MOTIVOS_PERDIDA.map((m) => {
          const elegido = m === 'Otro' ? otro : !otro && valor === m;
          return (
            <button
              key={m}
              type="button"
              className={`opcion${elegido ? ' elegida' : ''}`}
              aria-pressed={elegido}
              onClick={() => {
                if (m === 'Otro') {
                  setOtro(true);
                  onChange(SUGERIDOS.includes(valor) ? '' : valor);
                } else {
                  setOtro(false);
                  onChange(m);
                }
              }}
            >
              {m}
            </button>
          );
        })}
      </div>
      {otro && (
        <input
          aria-label="Contanos el motivo"
          placeholder="Contanos el motivo…"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          autoFocus
        />
      )}
    </fieldset>
  );
}

interface Props {
  nombre: string;
  onConfirmar: (motivo: string) => void;
  onCancelar: () => void;
}

/** Se abre al pasar un contacto a Perdido: el motivo es obligatorio. */
export default function DialogoMotivo({ nombre, onConfirmar, onCancelar }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="mini"
      aria-labelledby="dialogo-motivo-titulo"
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!motivo.trim()) return setError(true);
          onConfirmar(motivo.trim());
        }}
      >
        <h2 id="dialogo-motivo-titulo">¿Por qué se perdió {nombre}?</h2>
        <SelectorMotivo
          valor={motivo}
          onChange={(v) => {
            setMotivo(v);
            setError(false);
          }}
        />
        {error && (
          <p className="error" role="alert">
            Elegí un motivo para marcarlo como perdido.
          </p>
        )}
        <div className="actions">
          <button type="submit">Marcar como perdido</button>
          <button type="button" className="sec" onClick={onCancelar}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
