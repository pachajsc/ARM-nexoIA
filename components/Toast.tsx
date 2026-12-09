'use client';

import { useCallback, useState } from 'react';

export type TipoToast = 'ok' | 'error';
export interface ToastItem {
  id: number;
  texto: string;
  tipo: TipoToast;
}
export type Avisar = (texto: string, tipo?: TipoToast) => void;

let siguienteId = 1;

/** Avisos no bloqueantes que se cierran solos. */
export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const cerrar = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);

  const avisar = useCallback<Avisar>(
    (texto, tipo = 'ok') => {
      const id = siguienteId++;
      setToasts((prev) => [...prev.slice(-2), { id, texto, tipo }]);
      setTimeout(() => cerrar(id), tipo === 'error' ? 6000 : 3500);
    },
    [cerrar],
  );

  return { toasts, avisar, cerrar };
}

export default function Toast({ toasts, onCerrar }: { toasts: ToastItem[]; onCerrar: (id: number) => void }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tipo}`}>
          <span>{t.texto}</span>
          <button type="button" className="toast-x" aria-label="Cerrar aviso" onClick={() => onCerrar(t.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
