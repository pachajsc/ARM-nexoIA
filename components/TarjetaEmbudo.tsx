'use client';

import { estadoSeguimiento } from '@/lib/contactos';
import { diaMes, dinero, relativo } from '@/lib/format';
import { destinosPara, nombreItem, telefonoItem, type Item, type Lugar } from '@/lib/embudo';
import { claseOferta, ofertaCorta } from '@/lib/prospectos';
import { TEMP_LABEL } from '@/lib/types';
import CopiarMensaje from './CopiarMensaje';
import MenuMoverA from './MenuMoverA';
import OrigenChip from './OrigenChip';
import { IconoLlama, IconoReloj, IconoResponder } from './Iconos';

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
  // Por contactar: el primer mensaje (o, si no hay, el de la oferta). Ya contactados: el mensaje de la oferta, para seguir.
  const porContactar = i.tipo === 'prospecto' && i.lugar === 'Por contactar';
  const mensaje =
    i.tipo !== 'prospecto'
      ? null
      : porContactar
        ? i.p.mensaje?.trim() || i.p.mensaje_oferta?.trim() || null
        : i.p.mensaje_oferta?.trim() || null;
  const tituloMensaje =
    porContactar && i.tipo === 'prospecto' && i.p.mensaje?.trim() ? 'Primer mensaje' : 'Mensaje según lo que le falta';
  const oferta = i.tipo === 'prospecto' ? i.p.oferta : null;
  const ofertaTxt = ofertaCorta(oferta);
  const temp = i.tipo === 'lead' && i.lugar !== 'Descartado' ? i.c.temperatura : null;
  const seg = i.tipo === 'lead' && i.lugar !== 'Descartado' && i.lugar !== 'Cliente' ? estadoSeguimiento(i.c.seguimiento_at, ahora) : null;
  const valor = i.tipo === 'lead' && i.c.valor != null ? dinero(i.c.valor, i.c.moneda) : null;
  const origen = i.tipo === 'lead' ? i.c.origen : i.p.origen;
  const tieneWeb = i.tipo === 'prospecto' && i.p.estado === 'Tiene web';

  return (
    <article ref={raizRef} style={style} className={clases} data-temp={temp ?? undefined}>
      <button
        ref={activadorRef}
        type="button"
        className="card-main"
        {...activadorProps}
        aria-roledescription="tarjeta arrastrable"
        aria-label={`${nombre}, ${i.lugar}${temp ? `, ${TEMP_LABEL[temp]}` : ''}.${sinFicha ? '' : ' Abrir ficha'}`}
        onClick={() => onAbrir(i)}
      >
        <span className="card-top">
          <span className="name">{nombre}</span>
          {temp && (
            <span className={`pill ${temp}`}>
              {temp === 'caliente' && <IconoLlama size={13} />}
              {TEMP_LABEL[temp]}
            </span>
          )}
        </span>
        {detalle && <span className="meta">{detalle}</span>}
        {texto && <span className="res">{texto}</span>}
        {(reaparecio || seg === 'vencido' || seg === 'hoy' || valor) && (
          <span className="card-destacadas">
            {reaparecio && <span className="pill nuevo"><IconoResponder size={13} /> Volvió a escribir</span>}
            {seg === 'vencido' && <span className="pill vencido"><IconoReloj size={13} /> Seguimiento vencido</span>}
            {seg === 'hoy' && <span className="pill hoy"><IconoReloj size={13} /> Seguir hoy</span>}
            {valor && <span className="pill valor">{valor}</span>}
          </span>
        )}
        {(origen || tieneWeb || ofertaTxt || cuando) && (
          <span className="card-pie">
            <OrigenChip origen={origen} />
            {tieneWeb && <span className="chip">Tiene web</span>}
            {ofertaTxt && (
              <span className={`chip oferta ${claseOferta(oferta)}`} title={oferta ?? undefined}>
                {ofertaTxt}
              </span>
            )}
            {cuando && <span className="cuando">{cuando}</span>}
          </span>
        )}
      </button>

      {!overlay && mensaje && <CopiarMensaje texto={mensaje} telefono={tel} titulo={tituloMensaje} />}

      {!overlay && i.tipo === 'prospecto' && ((tel && !mensaje) || i.lugar === 'Por contactar' || sinFicha) && (
        <div className="card-acciones">
          {tel && !mensaje && (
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
