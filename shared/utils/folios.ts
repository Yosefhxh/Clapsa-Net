import 'server-only'

import { Prisma, type TipoOperacion } from '@prisma/client'
import prisma from '@/shared/lib/prisma'

type Cliente = Prisma.TransactionClient | typeof prisma

/** Prefijos de folio de clientes: CLPD directo, CLPF forwarder. */
export const PREFIJO_FOLIO = {
  DIRECTO: 'CLPD',
  FORWARDER: 'CLPF',
} as const

/** Prefijos de folio de operaciones según su tipo. Comparten un solo consecutivo: IMP-26-00001, EXP-26-00002… */
export const PREFIJO_OPERACION: Record<TipoOperacion, string> = {
  IMPO: 'IMP',
  EXPO: 'EXP',
}

/** Clave del contador compartido de operaciones en la tabla Consecutivo. */
const CONTADOR_OPERACION = 'OPERACION'

type Contador = (typeof PREFIJO_FOLIO)[keyof typeof PREFIJO_FOLIO] | typeof CONTADOR_OPERACION

const anioCorto = (anio: number) => String(anio % 100).padStart(2, '0')
const formato = (prefijo: string, anio2: string, n: number) => `${prefijo}-${anio2}-${String(n).padStart(5, '0')}`

/** Mayor consecutivo ya usado por ese contador y año (para arrancar el contador sin repetir). */
async function maximoExistente(db: Cliente, contador: Contador, anio2: string): Promise<number> {
  const filas =
    contador === CONTADOR_OPERACION
      ? await db.$queryRaw<{ n: number | null }[]>`
          SELECT MAX(CAST(SPLIT_PART("referenciaAutomatica", '-', 3) AS INTEGER)) AS n
          FROM "Trafico"
          WHERE "referenciaAutomatica" LIKE ${`${PREFIJO_OPERACION.IMPO}-${anio2}-%`}
             OR "referenciaAutomatica" LIKE ${`${PREFIJO_OPERACION.EXPO}-${anio2}-%`}`
      : await db.$queryRaw<{ n: number | null }[]>`
          SELECT MAX(CAST(SPLIT_PART("folio", '-', 3) AS INTEGER)) AS n
          FROM "Cliente" WHERE "folio" LIKE ${`${contador}-${anio2}-%`}`
  return Number(filas[0]?.n ?? 0)
}

/** Aparta el siguiente número del contador. El incremento es atómico en la BD: dos registros simultáneos nunca lo repiten. */
async function apartarNumero(contador: Contador, db: Cliente): Promise<{ anio2: string; n: number }> {
  const anio = new Date().getFullYear()
  const anio2 = anioCorto(anio)
  const semilla = await maximoExistente(db, contador, anio2)
  const [fila] = await db.$queryRaw<{ ultimo: number }[]>`
    INSERT INTO "Consecutivo" ("prefijo", "anio", "ultimo") VALUES (${contador}, ${anio}, ${semilla + 1})
    ON CONFLICT ("prefijo", "anio") DO UPDATE SET "ultimo" = GREATEST("Consecutivo"."ultimo", ${semilla}) + 1
    RETURNING "ultimo"`
  return { anio2, n: fila.ultimo }
}

/** Número que recibiría el siguiente registro, sin apartarlo. */
async function verSiguienteNumero(contador: Contador, db: Cliente): Promise<{ anio2: string; n: number }> {
  const anio = new Date().getFullYear()
  const anio2 = anioCorto(anio)
  const [existente, consecutivo] = await Promise.all([
    maximoExistente(db, contador, anio2),
    db.consecutivo.findUnique({ where: { prefijo_anio: { prefijo: contador, anio } }, select: { ultimo: true } }),
  ])
  return { anio2, n: Math.max(existente, consecutivo?.ultimo ?? 0) + 1 }
}

/** Siguiente folio de cliente `PREFIJO-AA-#####`. */
export async function generarFolio(prefijo: (typeof PREFIJO_FOLIO)[keyof typeof PREFIJO_FOLIO], db: Cliente = prisma): Promise<string> {
  const { anio2, n } = await apartarNumero(prefijo, db)
  return formato(prefijo, anio2, n)
}

/** Siguiente folio de operación: `IMP-AA-#####` o `EXP-AA-#####` según el tipo. */
export async function generarFolioOperacion(tipo: TipoOperacion, db: Cliente = prisma): Promise<string> {
  const { anio2, n } = await apartarNumero(CONTADOR_OPERACION, db)
  return formato(PREFIJO_OPERACION[tipo], anio2, n)
}

/**
 * Folio que recibiría el siguiente cliente, sin apartarlo (solo para mostrarlo en pantalla).
 * El folio definitivo se asigna al guardar y puede cambiar si otra persona guarda antes.
 */
export async function verSiguienteFolio(prefijo: (typeof PREFIJO_FOLIO)[keyof typeof PREFIJO_FOLIO], db: Cliente = prisma): Promise<string> {
  const { anio2, n } = await verSiguienteNumero(prefijo, db)
  return formato(prefijo, anio2, n)
}

/** Igual que `verSiguienteFolio`, para operaciones; el registro cambia el prefijo si se elige exportación. */
export async function verSiguienteFolioOperacion(tipo: TipoOperacion = 'IMPO', db: Cliente = prisma): Promise<string> {
  const { anio2, n } = await verSiguienteNumero(CONTADOR_OPERACION, db)
  return formato(PREFIJO_OPERACION[tipo], anio2, n)
}

export async function generarSiguienteFolio(tipo: 'DIRECTO' | 'FORWARDER') {
  return generarFolio(PREFIJO_FOLIO[tipo])
}
