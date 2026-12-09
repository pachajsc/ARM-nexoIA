'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { NegocioResumen } from '@/lib/types';
import PushToggle from './PushToggle';
import SalirButton from './SalirButton';

interface Props {
  negocios: NegocioResumen[];
  email: string;
}

export default function Grilla({ negocios, email }: Props) {
  const [busqueda, setBusqueda] = useState('');
  const q = busqueda.trim().toLowerCase();
  const filtrados = negocios.filter((n) => !q || [n.nombre, n.rubro].join(' ').toLowerCase().includes(q));

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h1>Prospectos</h1>
          <small className="logo">Nexo<span className="grad">IA</span> CRM</small>
        </div>
        <div className="topbar-actions">
          <PushToggle />
          <SalirButton email={email} />
        </div>
      </header>

      <div className="filtros arriba">
        <input
          placeholder="Buscar por nombre o rubro…"
          aria-label="Buscar prospecto"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      <main className="grilla">
        <table>
          <thead>
            <tr>
              <th>Prospecto</th>
              <th>Rubro</th>
              <th>Contactos</th>
              <th>Calientes</th>
              <th>Ver</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((n) => (
              <tr key={n.id}>
                <td className="prospecto">
                  <Link href={`/?negocio=${n.id}`} className="name">
                    {n.nombre}
                  </Link>
                </td>
                <td data-label="Rubro">{n.rubro || '—'}</td>
                <td data-label="Contactos">{n.contactos}</td>
                <td data-label="Calientes">{n.calientes}</td>
                <td className="accion">
                  <Link href={`/?negocio=${n.id}`} className="ojo" aria-label={`Ver panel de ${n.nombre}`} title="Ver panel">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtrados.length === 0 && <p className="vacio">No hay prospectos que coincidan.</p>}
      </main>
    </div>
  );
}
