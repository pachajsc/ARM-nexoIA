import { dinero } from '@/lib/format';
import type { Kpis } from '@/lib/contactos';
import { IconoLlama } from './Iconos';

export default function KpisPanel({ kpis }: { kpis: Kpis }) {
  return (
    <section className="kpis" aria-label="Resumen">
      <div className="kpi">
        <b>{kpis.total}</b>
        <span>Leads</span>
      </div>
      <div className="kpi">
        <b>{kpis.calientes}</b>
        <span className="kpi-label">
          <IconoLlama size={14} className="ico-caliente" /> Calientes
        </span>
      </div>
      <div className={`kpi${kpis.seguimientosHoy ? ' alerta' : ''}`}>
        <b>{kpis.seguimientosHoy}</b>
        <span>Seguimientos para hoy</span>
      </div>
      <div className="kpi">
        <b className="kpi-monto">
          {kpis.ganadoMes.length
            ? kpis.ganadoMes.map((g) => <span key={g.moneda}>{dinero(g.total, g.moneda)}</span>)
            : '—'}
        </b>
        <span>Ganado este mes</span>
      </div>
      <div className="kpi">
        <b>{kpis.conversion == null ? '—' : `${kpis.conversion}%`}</b>
        <span>Conversión</span>
      </div>
    </section>
  );
}
