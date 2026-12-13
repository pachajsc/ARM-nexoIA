'use client';

import { useEffect, useRef, useState } from 'react';
import { MONEDAS } from '@/lib/types';
import { IconoTrofeo } from './Iconos';

interface Props {
  nombre: string;
  monedaInicial: string;
  /** valor null = "Omitir" */
  onConfirmar: (valor: number | null, moneda: string) => void;
  onCancelar: () => void;
}

/** Se abre al pasar un contacto a Ganado: el valor de la venta es opcional. */
export default function DialogoValor({ nombre, monedaInicial, onConfirmar, onCancelar }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [valor, setValor] = useState('');
  const [moneda, setMoneda] = useState(monedaInicial || 'ARS');
  const [error, setError] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="mini"
      aria-labelledby="dialogo-valor-titulo"
      onCancel={(e) => {
        e.preventDefault();
        onCancelar();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valor.trim()) return onConfirmar(null, moneda);
          const n = Number(valor);
          if (!Number.isFinite(n) || n < 0) return setError(true);
          onConfirmar(n, moneda);
        }}
      >
        <h2 id="dialogo-valor-titulo">
          <IconoTrofeo size={22} className="ico-logro" /> ¡{nombre} ganado!
        </h2>
        <p className="hint">Si querés, cargá el valor de la venta para verlo en “Ganado este mes”.</p>
        <div className="fila-valor">
          <label>
            Valor
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={valor}
              onChange={(e) => {
                setValor(e.target.value);
                setError(false);
              }}
              autoFocus
            />
          </label>
          <label>
            Moneda
            <select value={moneda} onChange={(e) => setMoneda(e.target.value)}>
              {MONEDAS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            El valor tiene que ser un número mayor o igual a 0.
          </p>
        )}
        <div className="actions">
          <button type="submit">Guardar</button>
          <button type="button" className="sec" onClick={() => onConfirmar(null, moneda)}>
            Omitir
          </button>
        </div>
      </form>
    </dialog>
  );
}
