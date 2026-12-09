'use client';

import { useRouter } from 'next/navigation';
import type { Negocio, Vista } from '@/lib/types';

interface Props {
  negocios: Negocio[];
  actual: Negocio;
  vista: Vista;
}

/** Título del panel: con un solo negocio, el nombre; con varios, un select que navega. */
export default function SelectorNegocio({ negocios, actual, vista }: Props) {
  const router = useRouter();

  if (negocios.length < 2) return <h1>{actual.nombre}</h1>;

  return (
    <>
      <h1 className="sr-only">{actual.nombre}</h1>
      <label className="selector-negocio">
        <span className="sr-only">Negocio</span>
        <select value={actual.id} onChange={(e) => router.push(`/?negocio=${e.target.value}&vista=${vista}`)}>
          {negocios.map((n) => (
            <option key={n.id} value={n.id}>
              {n.nombre}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
