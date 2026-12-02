import type { TipoOperacion } from '@prisma/client'
import { ETAPAS, type EstadoEtapa } from './etapas'

/*
 * Lo que usan el tablero, las barras de avance y las fichas. Todo sale del proceso por etapas de la
 * maqueta (domain/etapas.ts): 8 etapas en importación y 6 en exportación.
 */

/** Nombres de las etapas según el tipo de operación (iguales a la maqueta). */
export const FASES: Record<TipoOperacion, readonly string[]> = {
  IMPO: ETAPAS.IMPO.map((e) => e.n),
  EXPO: ETAPAS.EXPO.map((e) => e.n),
}

export type EstadoOperacion = 'EN_ESPERA_CLIENTE' | 'EN_PROCESO' | 'CERRADA'

export function estadoOperacion(ctx: { tieneCliente: boolean; tieneImportador: boolean; cerrada: boolean }): EstadoOperacion {
  if (ctx.cerrada) return 'CERRADA'
  if (!ctx.tieneCliente || !ctx.tieneImportador) return 'EN_ESPERA_CLIENTE'
  return 'EN_PROCESO'
}

export const COLUMNAS_TABLERO = [
  { id: 'espera', nombre: 'En espera de cliente', color: '#3157C2' },
  { id: 'previo', nombre: 'Previo en origen', color: '#5B86E5' },
  { id: 'transito', nombre: 'En tránsito', color: '#17677D' },
  { id: 'pedimento', nombre: 'Por pagar pedimento', color: '#E3A23B' },
  { id: 'reconocimiento', nombre: 'En reconocimiento', color: '#E0614F' },
  { id: 'desaduanado', nombre: 'Desaduanado', color: '#2E9E7A' },
] as const

export type ColumnaTablero = (typeof COLUMNAS_TABLERO)[number]['id']

/** Columna por etapa cuando la modulación aún no ocurre (índice = etapa - 1). */
const COLUMNA_POR_FASE: Record<TipoOperacion, ColumnaTablero[]> = {
  // 1 Apertura · 2 Arribo → tránsito; 3 Previo; 4 Glosa · 5 Proforma y pago · 6 Despacho → pedimento; 7 Entrega · 8 Cierre.
  IMPO: ['transito', 'transito', 'previo', 'pedimento', 'pedimento', 'pedimento', 'desaduanado', 'desaduanado'],
  // 1 Apertura → previo en origen; 2 Captura y pago → pedimento; 3 Ingreso · 4 Semáforo → tránsito; 5 Salida · 6 Cierre.
  EXPO: ['previo', 'pedimento', 'transito', 'transito', 'desaduanado', 'desaduanado'],
}

/** Lo que necesita el tablero de una operación. */
export interface OperacionTablero {
  tipo: TipoOperacion
  estado: EstadoOperacion
  /** Etapa actual (desde 1). */
  fase: number
  /** Estado de la etapa de modulación (semáforo): en reconocimiento o completada. */
  modulacion: EstadoEtapa | null
}

/** En qué columna del tablero va una operación; las cerradas no van en el tablero. */
export function columnaTablero(o: OperacionTablero): ColumnaTablero | null {
  if (o.estado === 'CERRADA') return null
  if (o.estado === 'EN_ESPERA_CLIENTE') return 'espera'
  if (o.modulacion === 'rec') return 'reconocimiento'
  if (o.modulacion === 'ok') return 'desaduanado'
  const cols = COLUMNA_POR_FASE[o.tipo]
  return cols[Math.min(cols.length, Math.max(1, o.fase)) - 1]
}

export type EstadoSegmento = 'ok' | 'act' | 'rec' | ''

/** Estado de cada etapa (8 en importación, 6 en exportación), para las barras de avance. */
export function segmentosFase(o: OperacionTablero): EstadoSegmento[] {
  const cerrada = o.estado === 'CERRADA'
  const rec = columnaTablero(o) === 'reconocimiento'
  return Array.from({ length: COLUMNA_POR_FASE[o.tipo].length }, (_, i) => (cerrada || i < o.fase - 1 ? 'ok' : i === o.fase - 1 ? (rec ? 'rec' : 'act') : ''))
}
