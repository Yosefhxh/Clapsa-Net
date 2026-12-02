/**
 * Cron de encargos conferidos: desmarca los vencidos (directos y forwarders) y avisa en las operaciones abiertas.
 * Ejecutar con: npm run test:integracion  (usa DATABASE_URL_TEST)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import prisma from '@/shared/lib/prisma'
import * as servicio from '@/features/operaciones/servicio/operaciones-servicio'
import { desmarcarEncargosVencidos } from '@/features/clientes/servicio/encargos'
import type { UsuarioSesion } from '@/shared/auth/session-types'
import { permisosPorDefecto } from '@/shared/auth/permisos'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@sin-base/x').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error(`Las pruebas de integración solo corren contra una base local (DATABASE_URL apunta a ${host}).`)
}

const sufijo = `e${Date.now().toString().slice(-6)}`
const DIA = 86_400_000
// «Ahora» fijo: 15 de enero a mediodía en México (18:00 UTC).
const ahora = new Date('2027-01-15T18:00:00Z')
/** Final de un día en hora de México, como lo guarda el registro de clientes. */
const finDeDia = (iso: string) => new Date(new Date(`${iso}T05:59:59Z`).getTime() + DIA)
const ids: number[] = []
let usuarioId: number
let traficoId: string

const cliente = async (n: string, tipo: 'DIRECTO' | 'FORWARDER', vence: Date | null) => {
  const c = await prisma.cliente.create({ data: { folio: `CLP${tipo[0]}-${sufijo}-${n}`, razonSocial: `Cliente ${n}`, rfc: `ENC${sufijo.slice(1)}${n}`, tipo, encargoConferido: true, fechaVigenciaEncargo: vence, padronImportadores: true } })
  ids.push(c.id)
  return c.id
}

beforeAll(async () => {
  const u = await prisma.usuario.create({ data: { nombre: 'Encargos ADMIN', correo: `admin${sufijo}@test.local`, passwordHash: 'x', tipoUsuario: 'ADMIN' } })
  usuarioId = u.id
  const admin: UsuarioSesion = { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  const directoVencido = await cliente('A1', 'DIRECTO', finDeDia('2027-01-14'))
  await cliente('A2', 'FORWARDER', new Date(ahora.getTime() - 30 * DIA))
  await cliente('A3', 'DIRECTO', finDeDia('2027-01-15')) // vence hoy: todavía vigente
  await cliente('A4', 'DIRECTO', finDeDia('2027-02-01'))
  await cliente('A5', 'DIRECTO', null) // sin fecha: no vence
  traficoId = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: new Date(), folioManual: null, clienteId: directoVencido, importadorId: directoVencido }, admin)
})

afterAll(async () => {
  await prisma.trafico.deleteMany({ where: { id: traficoId } })
  await prisma.cliente.deleteMany({ where: { id: { in: ids } } })
  await prisma.usuario.delete({ where: { id: usuarioId } })
})

describe('encargos conferidos vencidos', () => {
  it('desmarca los vencidos (directos y forwarders) y deja los vigentes, aun en su último día', async () => {
    const r = await desmarcarEncargosVencidos(ahora)
    const mios = r.desmarcados.filter((c) => ids.includes(c.id)).map((c) => c.folio).sort()
    expect(mios).toEqual([`CLPD-${sufijo}-A1`, `CLPF-${sufijo}-A2`])
    const estado = await prisma.cliente.findMany({ where: { id: { in: ids } }, select: { folio: true, encargoConferido: true }, orderBy: { folio: 'asc' } })
    expect(Object.fromEntries(estado.map((c) => [c.folio.slice(-2), c.encargoConferido]))).toEqual({ A1: false, A2: false, A3: true, A4: true, A5: true })
  })

  it('avisa en la bitácora de las operaciones abiertas del cliente', async () => {
    const ev = await prisma.eventoOperacion.findMany({ where: { traficoId, descripcion: { contains: 'Encargo conferido' } } })
    expect(ev).toHaveLength(1)
    expect(ev[0].descripcion).toContain('vencido el 14/01/2027')
    expect(ev[0].usuarioId).toBeNull()
  })

  it('una segunda corrida ya no encuentra nada nuevo', async () => {
    const r = await desmarcarEncargosVencidos(ahora)
    expect(r.desmarcados.filter((c) => ids.includes(c.id))).toHaveLength(0)
  })
})
