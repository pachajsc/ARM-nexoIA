'use client';

import { useState } from 'react';
import { aInputLocal, atajoSeguimiento, desdeInputLocal, fecha } from '@/lib/format';
import { estadoParaLugar, lugarDeContacto, type Lugar } from '@/lib/embudo';
import { MONEDAS, SEGUIMIENTO_LABEL, type CambiosContacto, type Contacto, type Miembro } from '@/lib/types';
import { SelectorMotivo } from './DialogoMotivo';
import { IconoMensaje } from './Iconos';

interface Props {
  contacto: Contacto;
  miembros: Miembro[];
  onGuardar: (cambios: CambiosContacto) => Promise<boolean>;
}

const ETAPAS_LEAD: Lugar[] = ['Respondió', 'Interesado', 'Cliente', 'Descartado'];

const vacioANull = (v: string) => (v.trim() ? v.trim() : null);
const mismasEtiquetas = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function EditorEtiquetas({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  const [texto, setTexto] = useState('');

  function agregar() {
    const t = texto.trim().replace(/^#/, '');
    if (t && !valor.includes(t)) onChange([...valor, t]);
    setTexto('');
  }

  return (
    <div className="etiquetas-editor">
      {valor.map((t) => (
        <span key={t} className="chip">
          #{t}
          <button type="button" className="chip-x" aria-label={`Quitar etiqueta ${t}`} onClick={() => onChange(valor.filter((x) => x !== t))}>
            ×
          </button>
        </span>
      ))}
      <input
        aria-label="Agregar etiqueta"
        placeholder={valor.length ? 'Otra etiqueta + Enter' : 'Escribí una etiqueta + Enter'}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            agregar();
          } else if (e.key === 'Backspace' && !texto && valor.length) {
            onChange(valor.slice(0, -1));
          }
        }}
        onBlur={agregar}
      />
    </div>
  );
}

export default function FichaDatos({ contacto: c, miembros, onGuardar }: Props) {
  const [etapa, setEtapa] = useState<Lugar>(lugarDeContacto(c));
  const [notas, setNotas] = useState(c.notas ?? '');
  const [seguimiento, setSeguimiento] = useState(aInputLocal(c.seguimiento_at));
  const [valor, setValor] = useState(c.valor == null ? '' : String(c.valor));
  const [moneda, setMoneda] = useState(c.moneda || 'ARS');
  const [motivo, setMotivo] = useState(c.motivo_perdida ?? '');
  const [asignado, setAsignado] = useState(c.asignado_a ?? '');
  const [origen, setOrigen] = useState(c.origen ?? '');
  const [etiquetas, setEtiquetas] = useState<string[]>(c.etiquetas);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const tel = (c.telefono ?? '').replace(/\D/g, '');
  const respuestas = c.respuestas && typeof c.respuestas === 'object' ? Object.entries(c.respuestas) : [];
  const asignadoDesconocido = c.asignado_a && !miembros.some((m) => m.user_id === c.asignado_a);

  /** Solo las columnas editables que cambiaron. */
  function cambios(): CambiosContacto | string {
    const valorNum = valor.trim() === '' ? null : Number(valor);
    if (valorNum != null && (!Number.isFinite(valorNum) || valorNum < 0)) return 'El valor tiene que ser un número mayor o igual a 0.';
    if (etapa === 'Descartado' && !motivo.trim()) return 'Elegí un motivo para descartarlo.';

    const out: CambiosContacto = {};
    const estado = etapa === lugarDeContacto(c) ? c.estado : (estadoParaLugar(etapa) ?? c.estado);
    if (estado !== c.estado) out.estado = estado;
    if (vacioANull(notas) !== (c.notas ?? null)) out.notas = vacioANull(notas);
    if (seguimiento !== aInputLocal(c.seguimiento_at)) out.seguimiento_at = desdeInputLocal(seguimiento);
    if (valorNum !== c.valor) out.valor = valorNum;
    if (moneda !== c.moneda) out.moneda = moneda;
    if (estado === 'Perdido' && vacioANull(motivo) !== (c.motivo_perdida ?? null)) out.motivo_perdida = vacioANull(motivo);
    if ((asignado || null) !== c.asignado_a) out.asignado_a = asignado || null;
    if (vacioANull(origen) !== (c.origen ?? null)) out.origen = vacioANull(origen);
    if (!mismasEtiquetas(etiquetas, c.etiquetas)) out.etiquetas = etiquetas;
    return out;
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const r = cambios();
    if (typeof r === 'string') return setError(r);
    setError(null);
    setGuardando(true);
    await onGuardar(r);
    setGuardando(false);
  }

  const campoValor = (
    <div className="fila-valor span-2">
      <label>
        Valor
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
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
  );

  return (
    <form className="ficha-datos" onSubmit={guardar}>
      {/* Lo importante arriba: escribirle, qué entendió la IA y qué sigue. */}
      <div className="ficha-clave">
        {tel ? (
          <a className="boton-wa" href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer">
            <IconoMensaje size={18} /> Escribir por WhatsApp
          </a>
        ) : (
          <p className="hint">Sin teléfono cargado.</p>
        )}
        {c.resumen && (
          <p>
            <b>Qué pidió:</b> {c.resumen}
          </p>
        )}
        {c.proximo_paso && (
          <p>
            <b>Próximo paso:</b> {c.proximo_paso}
          </p>
        )}
      </div>

      <div className="form-grid">
        <label className="span-2">
          Etapa
          <select value={etapa} onChange={(e) => setEtapa(e.target.value as Lugar)}>
            {ETAPAS_LEAD.map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </label>

        {etapa === 'Descartado' && (
          <div className="span-2">
            <SelectorMotivo valor={motivo} onChange={setMotivo} />
          </div>
        )}
        {etapa === 'Cliente' && campoValor}

        <label className="span-2">
          Notas
          <textarea value={notas} onChange={(e) => setNotas(e.target.value)} />
        </label>
      </div>

      <details className="mas-datos">
        <summary>Más datos</summary>
        <dl>
          <dt>Teléfono</dt>
          <dd>{c.telefono || '—'}</dd>
          <dt>Email</dt>
          <dd>{c.email || '—'}</dd>
          <dt>Interés</dt>
          <dd>{c.interes || '—'}</dd>
          <dt>Puntaje</dt>
          <dd>
            {c.puntaje ?? '—'} / 100 {c.temperatura ? `(${c.temperatura})` : ''}
          </dd>
          <dt>Respuestas</dt>
          <dd>
            {respuestas.length
              ? respuestas.map(([k, v]) => (
                  <div key={k}>
                    • {k}: {String(v)}
                  </div>
                ))
              : '—'}
          </dd>
          <dt>Mensajes</dt>
          <dd>{c.mensajes}</dd>
          {c.seguimiento && (
            <>
              <dt>Seguimiento automático</dt>
              <dd>
                {SEGUIMIENTO_LABEL[c.seguimiento]}
                {c.seguimiento_at ? ` · último: ${fecha(c.seguimiento_at)}` : ''}
              </dd>
            </>
          )}
          <dt>Canal</dt>
          <dd>
            {c.canal} · desde {fecha(c.created_at)}
          </dd>
          {c.cerrado_at && (
            <>
              <dt>Cerrado</dt>
              <dd>{fecha(c.cerrado_at)}</dd>
            </>
          )}
        </dl>

        <div className="form-grid">
          {(miembros.length > 1 || c.asignado_a) && (
            <label>
              Asignado a
              <select value={asignado} onChange={(e) => setAsignado(e.target.value)}>
                <option value="">Sin asignar</option>
                {asignadoDesconocido && <option value={c.asignado_a!}>Cargando…</option>}
                {miembros.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.email}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="span-2 seguimiento">
            <label>
              Recordatorio de seguimiento
              <input type="datetime-local" value={seguimiento} onChange={(e) => setSeguimiento(e.target.value)} />
            </label>
            <div className="atajos" role="group" aria-label="Atajos de seguimiento">
              <button type="button" className="sec chico" onClick={() => setSeguimiento(atajoSeguimiento('manana'))}>
                Mañana
              </button>
              <button type="button" className="sec chico" onClick={() => setSeguimiento(atajoSeguimiento('tres'))}>
                En 3 días
              </button>
              <button type="button" className="sec chico" onClick={() => setSeguimiento(atajoSeguimiento('semana'))}>
                Próxima semana
              </button>
              {seguimiento && (
                <button type="button" className="sec chico" onClick={() => setSeguimiento('')}>
                  Quitar
                </button>
              )}
            </div>
          </div>

          {etapa !== 'Cliente' && campoValor}

          <label>
            Origen
            <input placeholder="Ej: Instagram, Cupón, Web" value={origen} onChange={(e) => setOrigen(e.target.value)} />
          </label>
          <div className="campo">
            <span className="campo-label">Etiquetas</span>
            <EditorEtiquetas valor={etiquetas} onChange={setEtiquetas} />
          </div>
        </div>
      </details>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
