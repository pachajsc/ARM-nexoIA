'use client';

import { useEffect, useRef, useState } from 'react';

/** Copia texto al portapapeles. Si la API moderna no está (o falla), usa un textarea oculto. */
async function copiar(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // sigue con el método viejo
  }
  try {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** Primer mensaje del prospecto, con botón para copiarlo y mandarlo a mano por WhatsApp. */
export default function CopiarMensaje({ texto }: { texto: string }) {
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState<'copiado' | 'error' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function alCopiar() {
    const ok = await copiar(texto);
    setAviso(ok ? 'copiado' : 'error');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAviso(null), 2000);
  }

  return (
    <div className="card-mensaje">
      <span className="card-mensaje-titulo">Primer mensaje</span>
      <button
        type="button"
        className={`card-mensaje-texto${abierto ? ' abierto' : ''}`}
        aria-expanded={abierto}
        title={abierto ? 'Ver menos' : 'Ver el mensaje completo'}
        onClick={() => setAbierto((a) => !a)}
      >
        {texto}
      </button>
      <div className="card-mensaje-pie">
        <span className={`card-mensaje-aviso${aviso === 'error' ? ' error' : ''}`} role="status" aria-live="polite">
          {aviso === 'copiado' && 'Copiado'}
          {aviso === 'error' && 'No se pudo copiar'}
        </span>
        <button type="button" className="sec mini" onClick={alCopiar}>
          Copiar
        </button>
      </div>
    </div>
  );
}
