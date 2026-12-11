import { claseOrigen, origenCorto } from '@/lib/prospectos';

/** Etiqueta "de dónde vino" (Maps, Instagram, Web, Referido…). No muestra nada si no hay origen. */
export default function OrigenChip({ origen }: { origen: string | null | undefined }) {
  const texto = origenCorto(origen);
  if (!texto) return null;
  return (
    <span className={`chip origen ${claseOrigen(origen)}`} title={`Origen: ${origen}`}>
      {texto}
    </span>
  );
}
