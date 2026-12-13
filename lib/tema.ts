// Modo claro / oscuro del panel. Sin 'use client': el layout (servidor) usa el script.

export type Tema = 'claro' | 'oscuro';
export const CLAVE_TEMA = 'nexoia-crm:tema';
export const COLOR_BARRA: Record<Tema, string> = { oscuro: '#04070f', claro: '#f5f7fb' };

/**
 * Corre antes de pintar (va en <head>): aplica el tema guardado o, la primera vez, el del sistema.
 * Así no se ve un parpadeo del tema equivocado.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem('${CLAVE_TEMA}');if(t!=='claro'&&t!=='oscuro'){t=window.matchMedia('(prefers-color-scheme: light)').matches?'claro':'oscuro'}document.documentElement.dataset.tema=t}catch(e){document.documentElement.dataset.tema='oscuro'}})();`;
