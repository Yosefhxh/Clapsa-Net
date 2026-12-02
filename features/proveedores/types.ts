import type { TipoProveedor } from '@prisma/client';

export const ETIQUETA_TIPO_PROVEEDOR: Record<TipoProveedor, string> = {
  LOGISTICA: 'Logística',
  ADUANAL: 'Aduanal',
  GENERALES: 'Generales',
};

export { SUGERIDOS_PROVEEDOR } from './servicios';

/** Clase de color por categoría (pill y acento). */
export const CLASE_TIPO_PROVEEDOR: Record<TipoProveedor, string> = {
  LOGISTICA: 'logistica',
  ADUANAL: 'aduanal',
  GENERALES: 'generales',
};
