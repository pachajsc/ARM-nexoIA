'use client';

import type { Vista } from '@/lib/types';

const OPCIONES: { valor: Vista; texto: string }[] = [
  { valor: 'tablero', texto: 'Tablero' },
  { valor: 'grilla', texto: 'Grilla' },
];

/** Control segmentado con radios nativos: flechas para cambiar, accesible sin JS extra. */
export default function VistaSwitch({ vista, onChange }: { vista: Vista; onChange: (v: Vista) => void }) {
  return (
    <div className="segmentado" role="radiogroup" aria-label="Vista de contactos">
      {OPCIONES.map((o) => (
        <label key={o.valor} className={vista === o.valor ? 'activo' : undefined}>
          <input
            type="radio"
            name="vista"
            value={o.valor}
            checked={vista === o.valor}
            onChange={() => onChange(o.valor)}
          />
          {o.texto}
        </label>
      ))}
    </div>
  );
}
