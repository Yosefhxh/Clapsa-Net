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
let pasoServicio: { id: string; clave: string }

const op = async () => (await dalObtenerOperacion(traficoId))!

beforeAll(async () => {
  const u = await prisma.usuario.create({ data: { nombre: 'Gastos ADMIN', correo: `admin${sufijo}@test.local`, passwordHash: 'x', tipoUsuario: 'ADMIN' } })
  admin = { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  const c = await prisma.cliente.create({ data: { folio: `CLPD-${sufijo}`, razonSocial: 'Importadora Gastos', rfc: `IGA${sufijo.slice(1)}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  clienteId = c.id
  traficoId = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: new Date(), folioManual: null, clienteId, importadorId: clienteId }, admin)
  const tp = await prisma.traficoPaso.findFirstOrThrow({ where: { traficoId, paso: { esServicio: true } }, include: { paso: true } })
  pasoServicio = { id: tp.pasoId, clave: tp.paso.clave }
  const p = await prisma.proveedores.create({
    data: {
      tipoProveedor: 'LOGISTICA', razonSocial: `Proveedor Gastos ${sufijo}`, rfc: `PGA${sufijo.slice(1)}CD1`, correo: `prov${sufijo}@test.local`,
      telefono: '3140000000', direccion: 'Calle 1, Manzanillo', aduanas: ['Manzanillo'],
      servicios: { create: { pasoId: pasoServicio.id, tarifaBase: 1500 } },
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
    const { id } = await servicio.guardarGasto(traficoId, null, { proveedorId, pasoId: pasoServicio.id, monto: 1200, fecha: hoy, nota: ' Flete ' }, null, false, admin)
    let o = await op()
    expect(o.gastos).toHaveLength(1)
    expect(o.gastos[0]).toMatchObject({ monto: 1200, nota: 'Flete', fecha: hoy, deProceso: false, factura: null })
    await servicio.guardarGasto(traficoId, id, { proveedorId, pasoId: pasoServicio.id, monto: 1800, fecha: hoy, nota: null }, null, false, admin)
    o = await op()
    expect(o.gastos[0].monto).toBe(1800)
    expect(o.eventos.some((e) => e.descripcion === 'Gasto de proveedor editado')).toBe(true)
    await servicio.eliminarGasto(traficoId, id, admin)
    expect((await op()).gastos).toHaveLength(0)
  })

  it('valida importe, fecha futura y que el proveedor preste el servicio', async () => {
    const otroPaso = await prisma.paso.findFirstOrThrow({ where: { esServicio: true, id: { not: pasoServicio.id } } })
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, pasoId: pasoServicio.id, monto: 0, fecha: hoy, nota: null }, null, false, admin)).rejects.toThrow('importe')
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, pasoId: pasoServicio.id, monto: 10, fecha: '2099-01-01', nota: null }, null, false, admin)).rejects.toThrow('futura')
    await expect(servicio.guardarGasto(traficoId, null, { proveedorId, pasoId: otroPaso.id, monto: 10, fecha: hoy, nota: null }, null, false, admin)).rejects.toThrow('servicio')
  })

  it('asignar proveedor con costo en Proceso crea su gasto; quitarlo lo borra', async () => {
    const paso = (await op()).pasos.find((p) => p.clave === pasoServicio.clave)!
    await servicio.asignarProveedorPaso(paso.id, proveedorId, 2500, admin)
    let o = await op()
    expect(o.gastos).toHaveLength(1)
    expect(o.gastos[0]).toMatchObject({ monto: 2500, deProceso: true })
    // Editar el gasto actualiza el costo del paso.
    await servicio.guardarGasto(traficoId, o.gastos[0].id, { proveedorId, pasoId: pasoServicio.id, monto: 2700, fecha: hoy, nota: null }, null, false, admin)
    expect((await op()).pasos.find((p) => p.id === paso.id)?.costo).toBe(2700)
    await servicio.asignarProveedorPaso(paso.id, null, null, admin)
    o = await op()
    expect(o.gastos).toHaveLength(0)
    expect(o.pasos.find((p) => p.id === paso.id)?.proveedor).toBeNull()
  })

  it('eliminar un gasto que vino de Proceso quita al proveedor del paso', async () => {
    const paso = (await op()).pasos.find((p) => p.clave === pasoServicio.clave)!
    await servicio.asignarProveedorPaso(paso.id, proveedorId, 900, admin)
    const g = (await op()).gastos[0]
    await servicio.eliminarGasto(traficoId, g.id, admin)
    const o = await op()
    expect(o.gastos).toHaveLength(0)
    expect(o.pasos.find((p) => p.id === paso.id)?.costo).toBeNull()
  })
})
