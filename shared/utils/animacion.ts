/** ¿El usuario pidió reducir el movimiento? (sin navegador, se asume que no). */
export const movimientoReducido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Para animaciones que deben durar al menos `minimo` ms aunque la acción termine antes:
 * se crea al empezar y devuelve cuánto falta para cumplir ese mínimo.
 */
export function duracionMinima(minimo: number): () => number {
  const inicio = Date.now()
  return () => Math.max(0, minimo - (Date.now() - inicio))
}
