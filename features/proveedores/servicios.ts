import type { TipoOperacion, TipoProveedor } from '@prisma/client'

/*
 * Servicios que prestan los proveedores: lista fija, igual que la maqueta (ya no dependen del catálogo de pasos).
 * Se marcan al registrar un proveedor (con su tarifa base) y se usan al capturar un pago a terceros.
 */
export const SERVICIOS = [
  { clave: 'FLETE_MARITIMO', nombre: 'Flete Marítimo' },
  { clave: 'FLETE_AEREO', nombre: 'Flete Aéreo' },
  { clave: 'FT_INTERMODAL', nombre: 'F.T. Intermodal' },
  { clave: 'FT_NACIONAL', nombre: 'F.T. Nacional' },
  { clave: 'ALMACENAJE', nombre: 'Almacenaje' },
  { clave: 'MANIOBRAS_PORTUARIAS', nombre: 'Maniobras Portuarias' },
  { clave: 'MANIOBRAS_ALMACEN', nombre: 'Maniobras en Almacén' },
  { clave: 'UVA', nombre: 'UVA' },
  { clave: 'AGENCIA_NAVIERA', nombre: 'Agencia Naviera' },
  { clave: 'OTROS', nombre: 'Otros Servicios' },
] as const

export type ClaveServicio = (typeof SERVICIOS)[number]['clave']

const NOMBRES = new Map<string, string>(SERVICIOS.map((s) => [s.clave, s.nombre]))
const ORDEN = new Map<string, number>(SERVICIOS.map((s, i) => [s.clave, i]))

export const esServicio = (clave: string): clave is ClaveServicio => NOMBRES.has(clave)
export const nombreServicio = (clave: string) => NOMBRES.get(clave) ?? clave
export const ordenServicio = (clave: string) => ORDEN.get(clave) ?? SERVICIOS.length

/** Servicios que se sugieren (no se marcan solos) según el tipo de proveedor. */
export const SUGERIDOS_PROVEEDOR: Record<TipoProveedor, ClaveServicio[]> = {
  LOGISTICA: ['FLETE_MARITIMO', 'FLETE_AEREO', 'FT_INTERMODAL', 'FT_NACIONAL', 'MANIOBRAS_PORTUARIAS', 'MANIOBRAS_ALMACEN', 'AGENCIA_NAVIERA'],
  ADUANAL: ['UVA', 'ALMACENAJE', 'OTROS'],
  GENERALES: ['OTROS'],
}

/** Etapa del proceso donde ocurre cada servicio (solo para mostrarlo en esa etapa; se captura en Pagos a Terceros). */
const SERVICIO_ETAPA: Record<TipoOperacion, Record<ClaveServicio, string>> = {
  IMPO: { FLETE_MARITIMO: 'arribo', FLETE_AEREO: 'arribo', FT_INTERMODAL: 'arribo', AGENCIA_NAVIERA: 'arribo', UVA: 'glosa', MANIOBRAS_PORTUARIAS: 'modulacion', ALMACENAJE: 'modulacion', FT_NACIONAL: 'entrega', MANIOBRAS_ALMACEN: 'entrega', OTROS: 'cierre' },
  EXPO: { FLETE_MARITIMO: 'salida', FLETE_AEREO: 'salida', FT_INTERMODAL: 'salida', AGENCIA_NAVIERA: 'salida', UVA: 'captura', MANIOBRAS_PORTUARIAS: 'modulacion', ALMACENAJE: 'modulacion', FT_NACIONAL: 'ingreso', MANIOBRAS_ALMACEN: 'ingreso', OTROS: 'cierre' },
}
export const etapaDelServicio = (tipo: TipoOperacion, clave: string) => (esServicio(clave) ? SERVICIO_ETAPA[tipo][clave] : null)
