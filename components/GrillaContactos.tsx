'use client';

import { useMemo, useState } from 'react';
import {
  direccionInicial,
  estadoSeguimiento,
  nombreCorto,
  ordenarParaGrilla,
  type ColumnaOrden,
  type Direccion,
} from '@/lib/contactos';
import { dinero, fechaCorta, relativo } from '@/lib/format';
import { lugarDeContacto, type Lugar } from '@/lib/embudo';
import { TEMP_LABEL, type Contacto } from '@/lib/types';
import OrigenChip from './OrigenChip';
import { IconoOrden, IconoReloj } from './Iconos';

const POR_PAGINA = 50;
const ETAPAS_LEAD: Lugar[] = ['Respondió', 'Interesado', 'Cliente', 'Descartado'];

const COLUMNAS: { col: ColumnaOrden; texto: string }[] = [
  { col: 'nombre', texto: 'Contacto' },
  { col: 'estado', texto: 'Etapa' },
  { col: 'temperatura', texto: 'Temperatura' },
  { col: 'puntaje', texto: 'Puntaje' },
  { col: 'interes', texto: 'Interés' },
  { col: 'origen', texto: 'Origen' },
  { col: 'asignado', texto: 'Asignado' },
  { col: 'seguimiento', texto: 'Seguimiento' },
  { col: 'valor', texto: 'Valor' },
  { col: 'ultima', texto: 'Última actividad' },
];

interface Props {
  contactos: Contacto[];
  ahora: number;
  emailDe: Map<string, string>;
  onAbrir: (c: Contacto) => void;
  onCambiarEtapa: (c: Contacto, etapa: Lugar) => void;
}

export default function GrillaContactos({ contactos, ahora, emailDe, onAbrir, onCambiarEtapa }: Props) {
  const [orden, setOrden] = useState<{ col: ColumnaOrden; dir: Direccion }>({ col: 'ultima', dir: 'desc' });
  const [limite, setLimite] = useState(POR_PAGINA);

  const ordenados = useMemo(
    () => ordenarParaGrilla(contactos, orden.col, orden.dir, emailDe),
    [contactos, orden, emailDe],
  );
  const visibles = ordenados.slice(0, limite);

  function ordenarPor(col: ColumnaOrden) {
    setOrden((o) =>
      o.col === col ? { col, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: direccionInicial(col) },
    );
  }

  if (contactos.length === 0) {
    return (
      <main className="grilla">
        <p className="vacio">No hay contactos que coincidan.</p>
      </main>
    );
  }

  return (
    <main className="grilla">
      <table>
        <caption className="sr-only">Contactos del negocio. Hacé clic en un encabezado para ordenar.</caption>
        <thead>
          <tr>
            {COLUMNAS.map(({ col, texto }) => {
              const activa = orden.col === col;
              return (
                <th
                  key={col}
                  scope="col"
                  aria-sort={activa ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button type="button" className="th-orden" onClick={() => ordenarPor(col)}>
                    {texto}
                    <span className="flecha">
                      <IconoOrden size={14} dir={activa ? orden.dir : undefined} />
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {visibles.map((c) => {
            const nombre = c.nombre || 'Sin nombre';
            const tel = (c.telefono ?? '').replace(/\D/g, '');
            const seg = estadoSeguimiento(c.seguimiento_at, ahora);
            return (
              <tr key={c.id} className="fila" onClick={() => onAbrir(c)}>
                <td className="contacto">
                  <button
                    type="button"
                    className="link-nombre"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAbrir(c);
                    }}
                  >
                    {nombre}
                  </button>
                  {tel && (
                    <a
                      className="tel"
                      href={`https://wa.me/${tel}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {c.telefono}
                    </a>
                  )}
                </td>
                <td data-label="Etapa" onClick={(e) => e.stopPropagation()}>
                  <select
                    className={`estado-select e-${ETAPAS_LEAD.indexOf(lugarDeContacto(c)) + 1}`}
                    aria-label={`Etapa de ${nombre}`}
                    value={lugarDeContacto(c)}
                    onChange={(e) => onCambiarEtapa(c, e.target.value as Lugar)}
                  >
                    {ETAPAS_LEAD.map((e) => (
                      <option key={e}>{e}</option>
                    ))}
                  </select>
                </td>
                <td data-label="Temperatura">
                  <span className={`pill ${c.temperatura ?? ''}`}>
                    {c.temperatura ? TEMP_LABEL[c.temperatura] : 'Sin calificar'}
                  </span>
                </td>
                <td data-label="Puntaje" className="num">
                  {c.puntaje ?? '—'}
                </td>
                <td data-label="Interés" className="interes">
                  {c.interes || '—'}
                </td>
                <td data-label="Origen">{c.origen ? <OrigenChip origen={c.origen} /> : '—'}</td>
                <td data-label="Asignado">{c.asignado_a ? nombreCorto(emailDe.get(c.asignado_a)) : '—'}</td>
                <td data-label="Seguimiento">
                  {seg ? <span className={`chip seg ${seg}`}>
                      <IconoReloj size={13} /> {fechaCorta(c.seguimiento_at)}
                    </span> : '—'}
                </td>
                <td data-label="Valor" className="num">
                  {dinero(c.valor, c.moneda)}
                </td>
                <td data-label="Última actividad" title={c.ultima_interaccion ?? undefined}>
                  {relativo(c.ultima_interaccion, ahora)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ordenados.length > limite && (
        <div className="cargar-mas">
          <button type="button" className="sec" onClick={() => setLimite((l) => l + POR_PAGINA)}>
            Cargar más ({ordenados.length - limite} restantes)
          </button>
        </div>
      )}
    </main>
  );
}
