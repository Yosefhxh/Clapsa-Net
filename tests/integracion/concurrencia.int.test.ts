/**
 * Concurrencia: varias personas trabajando al mismo tiempo sobre las mismas operaciones.
 * Ejecutar con: npm run test:integracion  (usa una base local)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import prisma from '@/shared/lib/prisma'
import * as servicio from '@/features/operaciones/servicio/operaciones-servicio'
import * as etapas from '@/features/operaciones/servicio/etapas-servicio'
import { dalObtenerOperacion } from '@/features/operaciones/dal/operaciones-dal'
import type { UsuarioSesion } from '@/shared/auth/session-types'
import { permisosPorDefecto } from '@/shared/auth/permisos'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@sin-base/x').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error(`Las pruebas de integración solo corren contra una base local (DATABASE_URL apunta a ${host}).`)
}

const sufijo = Date.now().toString().slice(-6)
const usuarios: UsuarioSesion[] = []
const operaciones: string[] = []
let clienteId: number

const crearUsuario = async (tipoUsuario: 'ADMIN' | 'OPERADOR' | 'CUMPLIMIENTO', n: number) => {
  const u = await prisma.usuario.create({ data: { nombre: `Concurrencia ${tipoUsuario} ${n}`, correo: `conc-${tipoUsuario.toLowerCase()}${n}-${sufijo}@test.local`, passwordHash: 'x', tipoUsuario } })
  const s = { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  usuarios.push(s)
  return s
}
const nueva = async (usuario: UsuarioSesion) => {
  const id = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: null, folioManual: null, clienteId, importadorId: clienteId }, usuario)
  operaciones.push(id)
  return id
}

beforeAll(async () => {
  const c = await prisma.cliente.create({ data: { folio: `CLPD-C-${sufijo}`, razonSocial: 'Importadora Concurrente', rfc: `ICO${sufijo}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  clienteId = c.id
})

afterAll(async () => {
  await prisma.trafico.deleteMany({ where: { id: { in: operaciones } } })
  await prisma.cliente.deleteMany({ where: { id: clienteId } })
  await prisma.usuario.deleteMany({ where: { id: { in: usuarios.map((u) => u.id) } } })
  await prisma.$disconnect()
})

describe('concurrencia', () => {
  it('10 operadores abren operaciones al mismo tiempo: cada una recibe un folio único y consecutivo', async () => {
    const operadores = await Promise.all(Array.from({ length: 10 }, (_, i) => crearUsuario('OPERADOR', i)))
    const ids = await Promise.all(operadores.map((u) => nueva(u)))
    const folios = (await prisma.trafico.findMany({ where: { id: { in: ids } }, select: { referenciaAutomatica: true } })).map((t) => Number(t.referenciaAutomatica.split('-')[2])).sort((a, b) => a - b)
    expect(new Set(folios).size).toBe(10)
    expect(folios.at(-1)! - folios[0]).toBe(9)
  })

  it('dos usuarios completan la misma etapa a la vez: solo una vez se completa y se registra', async () => {
    const [a, b] = await Promise.all([crearUsuario('ADMIN', 1), crearUsuario('OPERADOR', 99)])
    const id = await nueva(a)
    for (const c of ['factura', 'pl', 'bl']) await prisma.archivoEtapa.create({ data: { traficoId: id, etapa: 'apertura', categoria: c, nombre: `${c}.pdf`, url: `/x/${c}.pdf`, tamano: 1, mime: 'application/pdf', revision: 'APROBADO' } })
    const r = await Promise.allSettled([etapas.completarEtapaProceso(id, 'apertura', a), etapas.completarEtapaProceso(id, 'apertura', b)])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    expect(String((r.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason)).toMatch('ya está completada')
    const o = (await dalObtenerOperacion(id))!
    expect(o.proceso.estado.apertura).toBe('ok')
    expect(o.eventos.filter((e) => e.descripcion === 'Estatus actualizado')).toHaveLength(1)
  })

  it('dos revisores de Cumplimiento deciden el mismo documento a la vez: solo cuenta una decisión', async () => {
    const [operador, r1, r2] = await Promise.all([crearUsuario('OPERADOR', 50), crearUsuario('CUMPLIMIENTO', 1), crearUsuario('CUMPLIMIENTO', 2)])
    const id = await nueva(operador)
    const doc = await prisma.archivoEtapa.create({ data: { traficoId: id, etapa: 'apertura', categoria: 'factura', nombre: 'factura.pdf', url: '/x/factura.pdf', tamano: 1, mime: 'application/pdf', subidoPorId: operador.id } })
    const r = await Promise.allSettled([
      etapas.revisarArchivoEtapa(id, doc.id, 'APROBADO', '', r1),
      etapas.revisarArchivoEtapa(id, doc.id, 'RECHAZADO', 'Ilegible, volver a escanear', r2),
    ])
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const o = (await dalObtenerOperacion(id))!
    expect(o.eventos.filter((e) => e.campo === 'Revisión')).toHaveLength(1)
    expect(['APROBADO', 'RECHAZADO']).toContain(o.archivos[0].revision)
  })

  it('dos operadores capturan la misma etapa a la vez: no se pierde ningún campo', async () => {
    const [a, b] = await Promise.all([crearUsuario('OPERADOR', 70), crearUsuario('OPERADOR', 71)])
    const id = await nueva(a)
    await Promise.all([
      etapas.guardarDatosEtapa(id, 'glosa', { fraccion: '84713001' }, a),
      etapas.guardarDatosEtapa(id, 'glosa', { nico: '00' }, b),
      etapas.guardarDatosEtapa(id, 'glosa', { ped: '261637116000999' }, a),
    ])
    expect((await dalObtenerOperacion(id))!.proceso.datos.glosa).toEqual({ fraccion: '84713001', nico: '00', ped: '261637116000999' })
  })
})
