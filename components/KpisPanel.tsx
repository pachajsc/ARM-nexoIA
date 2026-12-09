import { dinero } from '@/lib/format';
import type { Kpis } from '@/lib/contactos';

export default function KpisPanel({ kpis }: { kpis: Kpis }) {
  return (
    <section className="kpis" aria-label="Resumen">
      <div className="kpi">
        <b>{kpis.total}</b>
        <span>Contactos</span>
      </div>
      <div className="kpi">
        <b>{kpis.calientes}</b>
        <span>Calientes 🔥</span>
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
