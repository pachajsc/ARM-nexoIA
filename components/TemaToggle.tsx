'use client';

import { useEffect, useState } from 'react';
import { CLAVE_TEMA, COLOR_BARRA, type Tema } from '@/lib/tema';

function aplicar(t: Tema) {
  document.documentElement.dataset.tema = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[t]);
}

/** Botón para cambiar entre modo claro y oscuro. Queda guardado en este dispositivo. */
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

  const aClaro = tema !== 'claro';
  return (
    <button
      type="button"
      className="sec boton-icono tema-toggle"
      onClick={cambiar}
      aria-label={aClaro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={aClaro ? 'Modo claro' : 'Modo oscuro'}
    >
      <span aria-hidden="true">{aClaro ? '☀️' : '🌙'}</span>
      <span className="boton-texto">{aClaro ? 'Claro' : 'Oscuro'}</span>
    </button>
  );
}
