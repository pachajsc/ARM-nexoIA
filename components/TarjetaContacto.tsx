'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { estadoSeguimiento, iniciales } from '@/lib/contactos';
import { fechaCorta } from '@/lib/format';
import { SEGUIMIENTO_LABEL, TEMP_LABEL, type Contacto, type Estado } from '@/lib/types';
import MenuMoverA from './MenuMoverA';
import OrigenChip from './OrigenChip';

interface Props {
  contacto: Contacto;
  ahora: number;
  nuevo?: boolean;
  emailDe: Map<string, string>;
  onAbrir: (c: Contacto) => void;
  onMover: (c: Contacto, estado: Estado) => void;
}

interface VistaProps extends Props {
  /** Copia que sigue al dedo/mouse mientras se arrastra */
  overlay?: boolean;
  arrastrando?: boolean;
  raizRef?: (el: HTMLElement | null) => void;
  activadorRef?: (el: HTMLElement | null) => void;
  activadorProps?: Record<string, unknown>;
  style?: React.CSSProperties;
}

/** Contenido visual de la tarjeta (se usa en la columna y en el overlay del arrastre). */
export function TarjetaVista({
  contacto: c,
  ahora,
  nuevo,
  emailDe,
  onAbrir,
  onMover,
  overlay,
  arrastrando,
  raizRef,
  activadorRef,
  activadorProps,
  style,
}: VistaProps) {
  const nombre = c.nombre || 'Sin nombre';
  const seg = estadoSeguimiento(c.seguimiento_at, ahora);
  const email = c.asignado_a ? emailDe.get(c.asignado_a) : undefined;
  const clases = ['card', nuevo && 'nuevo', arrastrando && 'fantasma', overlay && 'overlay'].filter(Boolean).join(' ');

  return (
    <article ref={raizRef} style={style} className={clases}>
      <button
        ref={activadorRef}
        type="button"
        className="card-main"
        {...activadorProps}
        aria-roledescription="tarjeta arrastrable"
        aria-label={`${nombre}, ${c.estado}. Abrir ficha`}
        onClick={() => onAbrir(c)}
      >
        <span className="card-top">
          <span className="name">{nombre}</span>
          <span className={`pill ${c.temperatura ?? ''}`}>
            {c.temperatura ? TEMP_LABEL[c.temperatura] : 'Sin calificar'}
          </span>
        </span>
        {c.interes && <span className="meta">{c.interes}</span>}
        {c.resumen && <span className="res">{c.resumen}</span>}
        <span className="score" aria-label={`Puntaje ${c.puntaje ?? 0} de 100`}>
          <i style={{ width: `${Math.min(100, c.puntaje ?? 0)}%` }} />
        </span>
        {(seg || c.seguimiento || c.origen || c.etiquetas.length > 0 || c.asignado_a) && (
          <span className="card-pie">
            <OrigenChip origen={c.origen} />
            {c.seguimiento && (
              <span className={`chip auto ${c.seguimiento}`} title="Seguimiento automático">
                {SEGUIMIENTO_LABEL[c.seguimiento]}
              </span>
            )}
            {seg && (
              <span className={`chip seg ${seg}`} title="Seguimiento">
                ⏰ {seg === 'vencido' ? 'Vencido · ' : ''}
                {fechaCorta(c.seguimiento_at)}
              </span>
            )}
            {c.etiquetas.slice(0, 2).map((t) => (
              <span key={t} className="chip">
                #{t}
              </span>
            ))}
            {c.asignado_a && (
              <span className="avatar" title={`Asignado a ${email ?? '…'}`}>
                {iniciales(email)}
              </span>
            )}
          </span>
        )}
      </button>
      {!overlay && <MenuMoverA nombre={nombre} estadoActual={c.estado} onElegir={(e) => onMover(c, e)} />}
    </article>
  );
}

/** Tarjeta arrastrable dentro de una columna del tablero. */
export default function TarjetaContacto(props: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.contacto.id,
  });

  return (
    <TarjetaVista
      {...props}
      raizRef={setNodeRef}
      activadorRef={setActivatorNodeRef}
      activadorProps={{ ...attributes, ...listeners }}
      arrastrando={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    />
  );
}
