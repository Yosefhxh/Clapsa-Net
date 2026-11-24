/**
 * «Completar Etapa»: recorre una importación etapa por etapa contra una base de pruebas real.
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

const sufijo = `e${Date.now().toString().slice(-6)}`
let admin: UsuarioSesion
let editor: UsuarioSesion
let clienteId: number
let traficoId: string

const op = async () => (await dalObtenerOperacion(traficoId))!

beforeAll(async () => {
  const crearUsuario = async (tipoUsuario: 'ADMIN' | 'EDITOR') => {
    const u = await prisma.usuario.create({ data: { nombre: `Etapas ${tipoUsuario}`, correo: `${tipoUsuario.toLowerCase()}${sufijo}@test.local`, passwordHash: 'x', tipoUsuario } })
    return { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  }
  admin = await crearUsuario('ADMIN')
  editor = await crearUsuario('EDITOR')
  const c = await prisma.cliente.create({ data: { folio: `CLPD-${sufijo}`, razonSocial: 'Importadora Etapas', rfc: `IET${sufijo.slice(1)}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  clienteId = c.id
  traficoId = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: new Date(), folioManual: null, clienteId, importadorId: clienteId }, admin)
})

afterAll(async () => {
  if (traficoId) await prisma.trafico.delete({ where: { id: traficoId } }).catch(() => undefined)
  await prisma.cliente.deleteMany({ where: { id: clienteId } })
  await prisma.usuario.deleteMany({ where: { id: { in: [admin.id, editor.id] } } })
  await prisma.$disconnect()
})

describe('Completar Etapa', () => {
  it('respeta los bloqueos: sin documentos aprobados no deja completar el pedimento', async () => {
    await servicio.completarEtapa(traficoId, 2, admin)
    await servicio.completarEtapa(traficoId, 3, admin)
    await expect(servicio.completarEtapa(traficoId, 5, admin, { numeroPedimento: '261637116001850' })).rejects.toThrow('Faltan documentos')
    const o = await op()
    expect(o.pasos.filter((p) => p.fase === 2 || p.fase === 3).every((p) => p.estado === 'COMPLETADO' || p.estado === 'NO_APLICA')).toBe(true)
  })

  it('no repite una etapa ya completa', async () => {
    await expect(servicio.completarEtapa(traficoId, 2, admin)).rejects.toThrow('no tiene pasos pendientes')
  })

  it('el pedimento pide número válido y respeta el permiso', async () => {
    await prisma.documentoOperacion.updateMany({ where: { traficoId }, data: { estado: 'APROBADO' } })
    await servicio.completarEtapa(traficoId, 4, admin)
    await expect(servicio.completarEtapa(traficoId, 5, editor, { numeroPedimento: '261637116001850' })).rejects.toThrow('No tienes permiso')
    await expect(servicio.completarEtapa(traficoId, 5, admin)).rejects.toThrow('número de pedimento')
    await servicio.completarEtapa(traficoId, 5, admin, { numeroPedimento: '261637116001850' })
    expect((await op()).numeroPedimento).toBe('26 16 3711 6001850')
  })

  it('modulación: pide semáforo; con rojo queda en reconocimiento y luego se libera', async () => {
    await servicio.completarEtapa(traficoId, 6, admin)
    await expect(servicio.completarEtapa(traficoId, 7, admin)).rejects.toThrow('semáforo')
    expect(await servicio.completarEtapa(traficoId, 7, admin, { semaforo: 'ROJO' })).toEqual({ reconocimiento: true })
    expect((await op()).situacion).toBe('En reconocimiento')
    expect(await servicio.completarEtapa(traficoId, 7, admin)).toEqual({ reconocimiento: false })
    const o = await op()
    expect(o.semaforo).toBe('ROJO')
    expect(o.pasos.filter((p) => p.fase === 7).every((p) => p.estado === 'COMPLETADO' || p.estado === 'NO_APLICA')).toBe(true)
  })

  it('observaciones de la etapa: se guardan, se borran y quedan en la bitácora', async () => {
    await servicio.guardarObservacionesEtapa(traficoId, 3, '  Revalidado con la naviera  ', admin)
    expect((await op()).pasos.find((p) => p.fase === 3)?.observaciones).toBe('Revalidado con la naviera')
    await servicio.guardarObservacionesEtapa(traficoId, 3, '', admin)
    const o = await op()
    expect(o.pasos.find((p) => p.fase === 3)?.observaciones).toBeNull()
    expect(o.eventos.some((e) => e.descripcion === 'Observaciones de la etapa 3 actualizadas')).toBe(true)
  })

  it('la última etapa emite la cuenta y cierra la operación', async () => {
    await servicio.completarEtapa(traficoId, 8, admin)
    const o = await op()
    expect(o.estado).toBe('CERRADA')
    await expect(servicio.completarEtapa(traficoId, 8, admin)).rejects.toThrow('cerrada')
    await expect(servicio.guardarObservacionesEtapa(traficoId, 8, 'Tarde', admin)).rejects.toThrow('cerrada')
  })
})
