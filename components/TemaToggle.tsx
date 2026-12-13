'use client';

import { useEffect, useState } from 'react';
import { CLAVE_TEMA, COLOR_BARRA, type Tema } from '@/lib/tema';
import { IconoLuna, IconoSol } from './Iconos';

function aplicar(t: Tema) {
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[t]);
}

/** Interruptor de modo claro / oscuro (sol a la izquierda, luna a la derecha). Queda guardado en este dispositivo. */
export default function TemaToggle() {
  const [tema, setTema] = useState<Tema | null>(null);

  useEffect(() => {
    const t = document.documentElement.dataset.tema === 'claro' ? 'claro' : 'oscuro';
    setTema(t);
    aplicar(t);
  }, []);

  function cambiar() {
    const t: Tema = tema === 'claro' ? 'oscuro' : 'claro';
    setTema(t);
    aplicar(t);
    try {
      localStorage.setItem(CLAVE_TEMA, t);
    } catch {
      // sin localStorage, el cambio dura hasta recargar
    }
  }

  const oscuro = tema !== 'claro';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={oscuro}
      aria-label="Modo oscuro"
      title={oscuro ? 'Pasar a modo claro' : 'Pasar a modo oscuro'}
      className={`tema-switch${oscuro ? ' es-oscuro' : ''}`}
      onClick={cambiar}
      suppressHydrationWarning
    >
      <span className="tema-switch-pista">
        <IconoSol size={14} className="tema-switch-sol" />
        <IconoLuna size={14} className="tema-switch-luna" />
        <span className="tema-switch-perilla" />
      </span>
    </button>
  );
}
