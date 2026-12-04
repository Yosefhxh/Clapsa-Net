/**
 * Permisos propios de las etapas: validar y pagar el pedimento y modular piden «pedimento.gestionar»;
 * completar el cierre (emitir la cuenta de gastos) pide «cuenta.emitir». Sin el permiso la acción se
 * rechaza y la operación no cambia; con el permiso se completa.
 * Ejecutar con: npm run test:integracion  (usa una base local)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { TipoOperacion } from '@prisma/client'
import prisma from '@/shared/lib/prisma'
import * as servicio from '@/features/operaciones/servicio/operaciones-servicio'
import * as etapas from '@/features/operaciones/servicio/etapas-servicio'
import { ETAPAS, hoyIso } from '@/features/operaciones/domain/etapas'
import type { UsuarioSesion } from '@/shared/auth/session-types'
import { permisosPorDefecto, type Permiso } from '@/shared/auth/permisos'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@sin-base/x').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error(`Las pruebas de integración solo corren contra una base local (DATABASE_URL apunta a ${host}).`)
}

const sufijo = Date.now().toString().slice(-6)
const hoy = hoyIso()
const usuarios: UsuarioSesion[] = []
const operaciones: string[] = []
let clienteId: number
let admin: UsuarioSesion
/** Operador con los permisos por omisión: no tiene «pedimento.gestionar» ni «cuenta.emitir». */
let operador: UsuarioSesion
/** Operadores a los que se les dio el permiso en Configuración. */
let conPedimento: UsuarioSesion
let conCuenta: UsuarioSesion

const crearUsuario = async (tipoUsuario: 'ADMIN' | 'OPERADOR', n: number, extra: Permiso[] = []) => {
  const u = await prisma.usuario.create({ data: { nombre: `Permisos ${tipoUsuario} ${n}`, correo: `perm-${tipoUsuario.toLowerCase()}${n}-${sufijo}@test.local`, passwordHash: 'x', tipoUsuario } })
  const s = { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: [...permisosPorDefecto(u.tipoUsuario), ...extra] }
  usuarios.push(s)
  return s
}

/** Operación con las etapas anteriores a `etapa` ya completadas y `etapa` en proceso. */
const operacionEn = async (tipo: TipoOperacion, etapa: string) => {
  const id = await servicio.crearOperacion({ tipo, medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: null, folioManual: null, clienteId, importadorId: clienteId }, admin)
  operaciones.push(id)
  const et = ETAPAS[tipo]
  const i = et.findIndex((e) => e.k === etapa)
  const estado = Object.fromEntries(et.slice(0, i).map((e) => [e.k, 'ok']))
  await prisma.trafico.update({ where: { id }, data: { etapaActual: i, etapasEstado: { ...estado, [etapa]: 'prc' } } })
  return id
}

const documento = (traficoId: string, etapa: string, categoria: string) =>
  prisma.archivoEtapa.create({ data: { traficoId, etapa, categoria, nombre: `${categoria}.pdf`, url: `/uploads/prueba/${categoria}.pdf`, tamano: 1000, mime: 'application/pdf', revision: 'APROBADO', subidoPorId: admin.id } })

/** Lo que una acción rechazada no debe cambiar: el proceso, los datos, el pedimento, el cierre y la bitácora. */
const foto = async (id: string) => ({
  t: await prisma.trafico.findUniqueOrThrow({ where: { id }, select: { etapaActual: true, etapasEstado: true, etapasDatos: true, etapasFin: true, numeroPedimento: true, semaforo: true, cerradaEn: true } }),
  eventos: await prisma.eventoOperacion.count({ where: { traficoId: id } }),
})

beforeAll(async () => {
  const c = await prisma.cliente.create({ data: { folio: `CLPD-P-${sufijo}`, razonSocial: 'Importadora de Permisos', rfc: `IPE${sufijo}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  clienteId = c.id
  admin = await crearUsuario('ADMIN', 1)
  operador = await crearUsuario('OPERADOR', 1)
  conPedimento = await crearUsuario('OPERADOR', 2, ['pedimento.gestionar'])
  conCuenta = await crearUsuario('OPERADOR', 3, ['cuenta.emitir'])
})

afterAll(async () => {
  await prisma.trafico.deleteMany({ where: { id: { in: operaciones } } })
  await prisma.cliente.deleteMany({ where: { id: clienteId } })
  await prisma.usuario.deleteMany({ where: { id: { in: usuarios.map((u) => u.id) } } })
  await prisma.$disconnect()
})

describe('pedimento.gestionar: validar y pagar el pedimento, modular', () => {
  it('sin el permiso no se captura ni se completa el pago y nada cambia; con el permiso se completa', async () => {
    const id = await operacionEn('IMPO', 'pago')
    await prisma.cargoOperacion.create({ data: { traficoId: id, tipo: 'CONTRIBUCION', concepto: 'IGI', monto: 1000, moneda: 'MXN' } })
    await documento(id, 'pago', 'pago')
    const antes = await foto(id)

    await expect(etapas.guardarDatosEtapa(id, 'pago', { pagoRealizado: 'Realizado', fechaPago: hoy }, operador)).rejects.toThrow(/No tienes permiso para validar y pagar el pedimento/)
    await expect(etapas.completarEtapaProceso(id, 'pago', operador)).rejects.toThrow(/No tienes permiso para validar y pagar el pedimento/)
    expect(await foto(id)).toEqual(antes)

    // Las observaciones conservan su permiso: el operador sí las escribe.
    await etapas.guardarDatosEtapa(id, 'pago', { obs: 'Esperando la línea de captura' }, operador)
    expect((await foto(id)).t.etapasDatos).toEqual({ pago: { obs: 'Esperando la línea de captura' } })

    await etapas.guardarDatosEtapa(id, 'pago', { pagoRealizado: 'Realizado', fechaPago: hoy }, conPedimento)
    await etapas.completarEtapaProceso(id, 'pago', conPedimento)
    const despues = await foto(id)
    expect((despues.t.etapasEstado as Record<string, string>).pago).toBe('ok')
    expect((despues.t.etapasEstado as Record<string, string>).modulacion).toBe('prc')
  })

  it.each([
    ['IMPO', 'modulacion', { fechaMod: hoy, resultado: 'verde' }],
    ['EXPO', 'captura', { ped: '261637116000777', pagoRealizado: 'Realizado' }],
    ['EXPO', 'modulacion', { fechaMod: hoy, resultado: 'rojo' }],
  ] as const)('%s · %s: sin el permiso se rechaza y nada cambia; con el permiso se guarda', async (tipo, etapa, valores) => {
    const id = await operacionEn(tipo, etapa)
    const antes = await foto(id)
    await expect(etapas.guardarDatosEtapa(id, etapa, { ...valores }, operador)).rejects.toThrow('No tienes permiso')
    await expect(etapas.completarEtapaProceso(id, etapa, operador)).rejects.toThrow('No tienes permiso')
    expect(await foto(id)).toEqual(antes)

    await etapas.guardarDatosEtapa(id, etapa, { ...valores }, conPedimento)
    expect(((await foto(id)).t.etapasDatos as Record<string, Record<string, string>>)[etapa]).toMatchObject(valores)
  })
  it('un «ped» vacío enviado a una etapa sin ese campo no borra el número de pedimento', async () => {
    const id = await operacionEn('IMPO', 'arribo')
    await prisma.trafico.update({ where: { id }, data: { numeroPedimento: '26 16 3711 6000123' } })
    await etapas.guardarDatosEtapa(id, 'arribo', { ped: '' }, operador)
    expect((await foto(id)).t.numeroPedimento).toBe('26 16 3711 6000123')
  })
})

describe('cuenta.emitir: completar el cierre emite la cuenta de gastos', () => {
  it('sin el permiso no se cierra la operación y nada cambia; con el permiso se cierra', async () => {
    const id = await operacionEn('IMPO', 'cierre')
    await documento(id, 'cierre', 'cierre')
    const antes = await foto(id)

    await expect(etapas.completarEtapaProceso(id, 'cierre', operador)).rejects.toThrow(/No tienes permiso para emitir la cuenta de gastos/)
    // El permiso de capturar pedimento no sirve para cerrar.
    await expect(etapas.completarEtapaProceso(id, 'cierre', conPedimento)).rejects.toThrow(/No tienes permiso para emitir la cuenta de gastos/)
    expect(await foto(id)).toEqual(antes)

    // Las observaciones del cierre siguen abiertas al operador.
    await etapas.guardarDatosEtapa(id, 'cierre', { obs: 'Cliente pide la cuenta por correo' }, operador)

    await etapas.completarEtapaProceso(id, 'cierre', conCuenta)
    const despues = await foto(id)
    expect(despues.t.cerradaEn).not.toBeNull()
    expect((despues.t.etapasEstado as Record<string, string>).cierre).toBe('ok')
    expect(await prisma.eventoOperacion.count({ where: { traficoId: id, descripcion: 'Operación cerrada', usuarioId: conCuenta.id } })).toBe(1)
  })
})
