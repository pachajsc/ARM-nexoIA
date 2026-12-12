'use client';

import { diaMes, relativo } from '@/lib/format';
import { destinosPara, nombreItem, telefonoItem, type Item, type Lugar } from '@/lib/embudo';
import CopiarMensaje from './CopiarMensaje';
import MenuMoverA from './MenuMoverA';
import OrigenChip from './OrigenChip';

export interface AccionesTarjeta {
  onAbrir: (i: Item) => void;
  onMover: (i: Item, destino: Lugar) => void;
}

interface Props extends AccionesTarjeta {
  item: Item;
  ahora: number;
  nuevo?: boolean;
  /** Se está creando la ficha (prospecto → lead). */
  ocupado?: boolean;
  /** Copia que sigue al dedo/mouse mientras se arrastra */
  overlay?: boolean;
  arrastrando?: boolean;
  raizRef?: (el: HTMLElement | null) => void;
  activadorRef?: (el: HTMLElement | null) => void;
  activadorProps?: Record<string, unknown>;
  style?: React.CSSProperties;
}

/** Una sola tarjeta para leads y prospectos: nombre, de qué se trata, lo último que pasó y el origen. */
export default function TarjetaEmbudo({
  item: i,
  ahora,
  nuevo,
  ocupado,
  overlay,
  arrastrando,
  raizRef,
  activadorRef,
  activadorProps,
  style,
  onAbrir,
  onMover,
}: Props) {
  const nombre = nombreItem(i);
  const tel = telefonoItem(i);
  const clases = ['card', 'card-embudo', nuevo && 'nuevo', arrastrando && 'fantasma', overlay && 'overlay']
    .filter(Boolean)
    .join(' ');

  let detalle: string | null;
  let texto: string | null;
  let cuando: string | null;
  if (i.tipo === 'lead') {
    detalle = i.c.interes;
    texto = i.c.resumen || i.c.ultimo_mensaje;
    cuando = i.c.ultima_interaccion ? relativo(i.c.ultima_interaccion, ahora) : null;
  } else {
    detalle = [i.p.rubro, i.p.zona].filter(Boolean).join(' · ') || null;
    texto = null;
    cuando =
      i.lugar === 'Respondió' && i.p.respondio_at
        ? `respondió ${diaMes(i.p.respondio_at)}`
        : i.p.fecha_contacto && i.lugar !== 'Por contactar'
          ? `escrito ${diaMes(i.p.fecha_contacto)}`
          : null;
  }

  const reaparecio = i.tipo === 'lead' && i.c.seguimiento === 'reaparecio';
  const sinFicha = i.tipo === 'prospecto' && i.p.contacto_id == null;
  const mensaje = i.tipo === 'prospecto' && i.lugar === 'Por contactar' ? i.p.mensaje?.trim() : null;

  return (
    <article ref={raizRef} style={style} className={clases}>
      <button
        ref={activadorRef}
        type="button"
        className="card-main"
        {...activadorProps}
        aria-roledescription="tarjeta arrastrable"
        aria-label={`${nombre}, ${i.lugar}.${sinFicha ? '' : ' Abrir ficha'}`}
        onClick={() => onAbrir(i)}
      >
        <span className="card-top">
          <span className="name">{nombre}</span>
          {cuando && <span className="cuando">{cuando}</span>}
        </span>
        {detalle && <span className="meta">{detalle}</span>}
        {texto && <span className="res">{texto}</span>}
        {(i.tipo === 'lead' ? i.c.origen : i.p.origen) || reaparecio || (i.tipo === 'prospecto' && i.p.estado === 'Tiene web') ? (
          <span className="card-pie">
            <OrigenChip origen={i.tipo === 'lead' ? i.c.origen : i.p.origen} />
            {i.tipo === 'prospecto' && i.p.estado === 'Tiene web' && <span className="chip">Tiene web</span>}
            {reaparecio && <span className="chip auto reaparecio">Volvió a escribir</span>}
          </span>
        ) : null}
      </button>

      {!overlay && mensaje && <CopiarMensaje texto={mensaje} />}

      {!overlay && i.tipo === 'prospecto' && (tel || i.lugar === 'Por contactar' || sinFicha) && (
        <div className="card-acciones">
          {tel && (
            <a className="tel" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          )}
          {i.lugar === 'Por contactar' && (
            <button type="button" className="mini" onClick={() => onMover(i, 'Contactado')}>
              Ya le escribí
            </button>
          )}
          {i.lugar !== 'Por contactar' && i.lugar !== 'Contactado' && sinFicha && (
            <button
              type="button"
              className="sec mini"
              disabled={ocupado || !tel}
              title={tel ? undefined : 'No tiene teléfono cargado'}
              onClick={() => onAbrir(i)}
            >
              {ocupado ? 'Abriendo…' : 'Abrir ficha'}
            </button>
          )}
        </div>
      )}

      {!overlay && (
        <MenuMoverA<Lugar>
          nombre={nombre}
          estadoActual={i.lugar}
          opciones={destinosPara(i)}
          onElegir={(d) => onMover(i, d)}
        />
      )}
    </article>
  );
}
