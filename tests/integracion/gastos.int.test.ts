/**
 * «Pagos a terceros»: gastos de proveedores y su sincronización con la asignación de proveedores en Proceso.
 * Ejecutar con: npm run test:integracion  (usa DATABASE_URL_TEST)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import prisma from '@/shared/lib/prisma'
import * as servicio from '@/features/operaciones/servicio/operaciones-servicio'
import { dalObtenerOperacion } from '@/features/operaciones/dal/operaciones-dal'
import type { UsuarioSesion } from '@/shared/auth/session-types'
import { permisosPorDefecto } from '@/shared/auth/permisos'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@sin-base/x').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error(`Las pruebas de integración solo corren contra una base local (DATABASE_URL apunta a ${host}).`)
}

const sufijo = `g${Date.now().toString().slice(-6)}`
const hoy = new Date().toISOString().slice(0, 10)
let admin: UsuarioSesion
let clienteId: number
let proveedorId: number
let traficoId: string

const op = async () => (await dalObtenerOperacion(traficoId))!

beforeAll(async () => {
  const u = await prisma.usuario.create({ data: { nombre: 'Gastos ADMIN', correo: `admin${sufijo}@test.local`, passwordHash: 'x', tipoUsuario: 'ADMIN' } })
  admin = { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  const c = await prisma.cliente.create({ data: { folio: `CLPD-${sufijo}`, razonSocial: 'Importadora Gastos', rfc: `IGA${sufijo.slice(1)}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  clienteId = c.id
  traficoId = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: new Date(), folioManual: null, clienteId, importadorId: clienteId }, admin)
  const p = await prisma.proveedores.create({
    data: {
      tipoProveedor: 'LOGISTICA', razonSocial: `Proveedor Gastos ${sufijo}`, rfc: `PGA${sufijo.slice(1)}CD1`, correo: `prov${sufijo}@test.local`,
      telefono: '3140000000', direccion: 'Calle 1, Manzanillo', aduanas: ['Manzanillo'],
      servicios: { create: { servicio: 'FLETE_MARITIMO', tarifaBase: 1500 } },
    },
  })
  proveedorId = p.id
})

afterAll(async () => {
  if (traficoId) await prisma.trafico.delete({ where: { id: traficoId } }).catch(() => undefined)
  await prisma.proveedores.deleteMany({ where: { id: proveedorId } })
  await prisma.cliente.deleteMany({ where: { id: clienteId } })
  await prisma.usuario.deleteMany({ where: { id: admin.id } })
  await prisma.$disconnect()
})

describe('Pagos a terceros', () => {
  it('agrega, edita y elimina un gasto, y la cuenta lo suma', async () => {
    const { id } = await servicio.guardarGasto(traficoId, null, { proveedorId, servicio: 'FLETE_MARITIMO', monto: 1200, fecha: hoy, nota: ' Flete ' }, null, false, admin)
    let o = await op()
    expect(o.gastos).toHaveLength(1)
    expect(o.gastos[0]).toMatchObject({ monto: 1200, nota: 'Flete', fecha: hoy, servicio: 'Flete Marítimo', servicioClave: 'FLETE_MARITIMO', factura: null })
    await servicio.guardarGasto(traficoId, id, { proveedorId, servicio: 'FLETE_MARITIMO', monto: 1800, fecha: hoy, nota: null }, null, false, admin)
    o = await op()
    expect(o.gastos[0].monto).toBe(1800)
    expect(o.eventos.some((e) => e.descripcion === 'Gasto de proveedor editado')).toBe(true)
    await servicio.eliminarGasto(traficoId, id, admin)
    expect((await op()).gastos).toHaveLength(0)
  })

  it('valida importe, fecha futura y que el proveedor preste el servicio', async () => {
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, servicio: 'FLETE_MARITIMO', monto: 0, fecha: hoy, nota: null }, null, false, admin)).rejects.toThrow('importe')
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, servicio: 'FLETE_MARITIMO', monto: 10, fecha: '2099-01-01', nota: null }, null, false, admin)).rejects.toThrow('futura')
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, servicio: 'UVA', monto: 10, fecha: hoy, nota: null }, null, false, admin)).rejects.toThrow('servicio')
  })

  it('rechaza servicios que no están en la lista fija', async () => {
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, servicio: 'NO_EXISTE', monto: 10, fecha: hoy, nota: null }, null, false, admin)).rejects.toThrow('servicio')
  })
})
