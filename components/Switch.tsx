import type { ReactNode } from 'react';

interface Props {
  /** Encendido o apagado. */
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Nombre que lee el lector de pantalla ("Modo oscuro"). */
  label: string;
  /** Ícono del lado apagado (izquierda) y del lado encendido (derecha). Opcionales. */
  iconoApagado?: ReactNode;
  iconoEncendido?: ReactNode;
  title?: string;
  className?: string;
}

/** Interruptor accesible (role=switch): se mueve con clic, Espacio o Enter. */
export default function Switch({ checked, onChange, label, iconoApagado, iconoEncendido, title, className }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      className={`switch${checked ? ' encendido' : ''}${className ? ` ${className}` : ''}`}
      onClick={() => onChange(!checked)}
      suppressHydrationWarning
    >
      <span className="switch-pista">
        {iconoApagado && <span className="switch-icono switch-icono-apagado">{iconoApagado}</span>}
        {iconoEncendido && <span className="switch-icono switch-icono-encendido">{iconoEncendido}</span>}
        <span className="switch-perilla" />
      </span>
    </button>
  );
}
