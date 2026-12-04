/**
 * Recorre un despacho completo por etapas (como la maqueta) contra una base de pruebas real.
 * Ejecutar con: npm run test:integracion  (usa una base local)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import prisma from '@/shared/lib/prisma'
import * as servicio from '@/features/operaciones/servicio/operaciones-servicio'
import * as etapas from '@/features/operaciones/servicio/etapas-servicio'
import { dalListarOperaciones, dalObtenerOperacion } from '@/features/operaciones/dal/operaciones-dal'
import { hoyIso } from '@/features/operaciones/domain/etapas'
import type { UsuarioSesion } from '@/shared/auth/session-types'
import { permisosPorDefecto } from '@/shared/auth/permisos'

// Seguro: estas pruebas escriben en la BD; solo se permiten contra una base local.
const host = new URL(process.env.DATABASE_URL ?? 'postgresql://x@sin-base/x').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  throw new Error(`Las pruebas de integración solo corren contra una base local (DATABASE_URL apunta a ${host}).`)
}

const sufijo = Date.now().toString().slice(-6)
const hoy = hoyIso()
let admin: UsuarioSesion
let editor: UsuarioSesion
let cumplimiento: UsuarioSesion
let directoId: number
let forwarderId: number
const operaciones: string[] = []
let impo: string

const op = async (id = impo) => (await dalObtenerOperacion(id))!
/**
 * Documento de una etapa (sin subir archivo real: el registro basta para los requisitos). Por omisión
 * ya aprobado por Cumplimiento; la revisión se prueba aparte.
 */
const documento = (traficoId: string, etapa: string, categoria: string, revision: 'PENDIENTE' | 'APROBADO' = 'APROBADO', subidoPorId?: number) =>
  prisma.archivoEtapa.create({ data: { traficoId, etapa, categoria, nombre: `${categoria}.pdf`, url: `/uploads/prueba/${categoria}.pdf`, tamano: 1000, mime: 'application/pdf', revision, subidoPorId } })

beforeAll(async () => {
  const crearUsuario = async (tipoUsuario: 'ADMIN' | 'OPERADOR' | 'CUMPLIMIENTO') => {
    const u = await prisma.usuario.create({ data: { nombre: `Prueba ${tipoUsuario}`, correo: `${tipoUsuario.toLowerCase()}${sufijo}@test.local`, passwordHash: 'x', tipoUsuario } })
    return { id: u.id, nombre: u.nombre, correo: u.correo, tipoUsuario: u.tipoUsuario, inicioSesion: new Date().toISOString(), permisos: permisosPorDefecto(u.tipoUsuario) }
  }
  admin = await crearUsuario('ADMIN')
  editor = await crearUsuario('OPERADOR')
  cumplimiento = await crearUsuario('CUMPLIMIENTO')
  const directo = await prisma.cliente.create({ data: { folio: `CLPD-T-${sufijo}`, razonSocial: 'Importadora de Prueba', rfc: `IPR${sufijo}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
  const forwarder = await prisma.cliente.create({ data: { folio: `CLPF-T-${sufijo}`, razonSocial: 'Forwarder de Prueba', rfc: `FPR${sufijo}AB1`, tipo: 'FORWARDER' } })
  directoId = directo.id
  forwarderId = forwarder.id
})

afterAll(async () => {
  await prisma.trafico.deleteMany({ where: { id: { in: operaciones } } })
  await prisma.cliente.deleteMany({ where: { id: { in: [directoId, forwarderId] } } })
  await prisma.usuario.deleteMany({ where: { id: { in: [admin.id, editor.id, cumplimiento.id] } } })
  await prisma.$disconnect()
})

describe('despacho de importación por etapas', () => {
  it('abre la operación sin cliente: queda en espera, en apertura y con la ETA en su etapa', async () => {
    impo = await servicio.crearOperacion({ tipo: 'IMPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: new Date(`${hoy}T12:00:00Z`), folioManual: null, clienteId: null, importadorId: null }, admin)
    operaciones.push(impo)
    const o = await op()
    expect(o.folio).toMatch(/^IMP-\d{2}-\d{5}$/)
    expect(o.estado).toBe('EN_ESPERA_CLIENTE')
    expect(o.fases).toHaveLength(8)
    expect(o.proceso.estado).toEqual({ apertura: 'prc' })
    expect(o.proceso.datos.apertura?.eta).toBe(hoy)
  })

  it('la apertura pide cliente y la factura, la lista de empaque y el BL', async () => {
    await expect(etapas.completarEtapaProceso(impo, 'apertura', admin)).rejects.toThrow(/Cliente asignado/)
    await expect(servicio.asignarCliente(impo, forwarderId, null, admin)).rejects.toThrow(/elige al importador/)
    await servicio.asignarCliente(impo, forwarderId, directoId, editor)
    expect((await op()).estado).toBe('EN_PROCESO')
    await expect(etapas.completarEtapaProceso(impo, 'apertura', admin)).rejects.toThrow(/Factura Comercial/)
    for (const c of ['pl', 'bl']) await documento(impo, 'apertura', c)
  })

  it('Regla 1.4.14: sin la aprobación de Cumplimiento la etapa no avanza; quien captura no aprueba', async () => {
    const factura = await documento(impo, 'apertura', 'factura', 'PENDIENTE', editor.id)
    await expect(etapas.completarEtapaProceso(impo, 'apertura', editor)).rejects.toThrow(/Factura Comercial pendiente de aprobación/)
    // Ni el operador ni el administrador aprueban; Cumplimiento no aprueba lo que él mismo subió.
    await expect(etapas.revisarArchivoEtapa(impo, factura.id, 'APROBADO', '', editor)).rejects.toThrow('No tienes permiso')
    await expect(etapas.revisarArchivoEtapa(impo, factura.id, 'APROBADO', '', admin)).rejects.toThrow('No tienes permiso')
    const propia = await documento(impo, 'apertura', 'otros', 'PENDIENTE', cumplimiento.id)
    await expect(etapas.revisarArchivoEtapa(impo, propia.id, 'APROBADO', '', cumplimiento)).rejects.toThrow('quien captura no aprueba')
    // El rechazo lleva motivo y sigue bloqueando.
    await expect(etapas.revisarArchivoEtapa(impo, factura.id, 'RECHAZADO', '', cumplimiento)).rejects.toThrow('motivo')
    await etapas.revisarArchivoEtapa(impo, factura.id, 'RECHAZADO', 'No coincide con la lista de empaque', cumplimiento)
    await expect(etapas.completarEtapaProceso(impo, 'apertura', editor)).rejects.toThrow(/Factura Comercial rechazado/)
    await expect(etapas.revisarArchivoEtapa(impo, factura.id, 'APROBADO', '', cumplimiento)).rejects.toThrow('ya fue revisado')
    // Se sube una nueva y Cumplimiento la aprueba: queda quién y cuándo, y la etapa ya avanza.
    const nueva = await documento(impo, 'apertura', 'factura', 'PENDIENTE', editor.id)
    await etapas.revisarArchivoEtapa(impo, nueva.id, 'APROBADO', '', cumplimiento)
    const archivo = (await op()).archivos.find((a) => a.id === nueva.id)!
    expect(archivo.revision).toBe('APROBADO')
    expect(archivo.revisadoPor).toBe(cumplimiento.nombre)
    expect(archivo.revisadoEn).not.toBeNull()
    expect((await op()).eventos.find((e) => e.descripcion === 'Factura Comercial aprobado')).toMatchObject({ usuario: cumplimiento.nombre, campo: 'Revisión', antes: 'Pendiente', despues: 'Aprobado' })
    await etapas.completarEtapaProceso(impo, 'apertura', editor)
    const o = await op()
    expect(o.proceso.estado.apertura).toBe('ok')
    expect(o.proceso.estado.arribo).toBe('prc')
    expect(o.fases[o.fase - 1]).toBe('Arribo y Revalidación')
  })

  it('valida los archivos que se suben a una etapa', async () => {
    const pdf = new File([new Uint8Array([37, 80, 68, 70])], 'foto.pdf', { type: 'application/pdf' })
    await expect(etapas.subirArchivoEtapa(impo, 'previo', 'fotos', pdf, admin)).rejects.toThrow('JPG, PNG o WEBP')
    await expect(etapas.subirArchivoEtapa(impo, 'previo', 'factura', pdf, admin)).rejects.toThrow('no pide ese documento')
  })

  it('las fechas no pueden ser futuras; solo se guardan los campos de la etapa', async () => {
    await etapas.guardarDatosEtapa(impo, 'arribo', { fechaArribo: '2099-01-01', revalidacion: 'Revalidado', inventado: 'x' }, editor)
    expect((await op()).proceso.datos.arribo).toEqual({ fechaArribo: '2099-01-01', revalidacion: 'Revalidado' })
    await expect(etapas.completarEtapaProceso(impo, 'arribo', admin)).rejects.toThrow('posterior a hoy')
    await etapas.guardarDatosEtapa(impo, 'arribo', { fechaArribo: hoy }, editor)
    // Corregir un valor ya capturado queda en la bitácora con el campo, el valor anterior y el nuevo.
    expect((await op()).eventos.find((e) => e.campo === 'Fecha de Arribo')).toMatchObject({ usuario: editor.nombre, antes: '2099-01-01', despues: hoy })
    await etapas.completarEtapaProceso(impo, 'arribo', admin)
  })

  it('previo con incidencias pide describirlas y fotos', async () => {
    await etapas.guardarDatosEtapa(impo, 'previo', { fechaPrevio: hoy, incidencias: 'Sí', detalleInc: 'Faltan dos cajas' }, editor)
    await expect(etapas.completarEtapaProceso(impo, 'previo', admin)).rejects.toThrow(/Fotografías del Previo/)
    await documento(impo, 'previo', 'fotos')
    await etapas.completarEtapaProceso(impo, 'previo', admin)
  })

  it('glosa: fracción, NICO y pedimento de 15 dígitos, que se copia a la operación', async () => {
    await etapas.guardarDatosEtapa(impo, 'glosa', { fraccion: '8471.30.01', nico: '00', ped: '2616371' }, editor)
    await expect(etapas.completarEtapaProceso(impo, 'glosa', admin)).rejects.toThrow('15 dígitos')
    await etapas.guardarDatosEtapa(impo, 'glosa', { ped: '261637116000123' }, editor)
    await etapas.completarEtapaProceso(impo, 'glosa', admin)
    const o = await op()
    expect(o.numeroPedimento).toBe('26 16 3711 6000123')
    // Como la maqueta: el cliente (y su importador) se fija al completar la apertura.
    const otro = await prisma.cliente.create({ data: { folio: `CLPD-O-${sufijo}`, razonSocial: 'Otra Importadora', rfc: `OIM${sufijo}AB1`, tipo: 'DIRECTO', encargoConferido: true, padronImportadores: true } })
    try {
      await expect(servicio.asignarCliente(impo, forwarderId, otro.id, admin)).rejects.toThrow('se fijó al completar la apertura')
    } finally {
      await prisma.cliente.delete({ where: { id: otro.id } })
    }
    expect((await dalListarOperaciones()).find((x) => x.id === impo)?.situacion).toBe('Por pagar pedimento')
  })

  it('el semáforo exige el pago antes; la proforma pide al menos un concepto', async () => {
    await expect(etapas.completarEtapaProceso(impo, 'modulacion', admin)).rejects.toThrow('Primero completa el pago')
    await etapas.guardarDatosEtapa(impo, 'pago', { pagoRealizado: 'Realizado', fechaPago: hoy }, editor)
    await documento(impo, 'pago', 'pago')
    await expect(etapas.completarEtapaProceso(impo, 'pago', admin)).rejects.toThrow(/concepto con importe/)
    await servicio.agregarCargo(impo, { tipo: 'CONTRIBUCION', concepto: 'IGI', monto: 41250, moneda: 'MXN' }, admin)
    await servicio.agregarCargo(impo, { tipo: 'HONORARIO', concepto: 'Honorarios del despacho', monto: 8500, moneda: 'MXN' }, admin)
    await expect(servicio.agregarCargo(impo, { tipo: 'OTRO', concepto: 'Prueba', monto: 10, moneda: 'MXN' }, editor)).rejects.toThrow('No tienes permiso')
    await etapas.completarEtapaProceso(impo, 'pago', admin)
    expect((await op()).proceso.estado.pago).toBe('ok')
  })

  it('semáforo rojo: queda en reconocimiento y pide liberación, resultado y acta', async () => {
    await etapas.guardarDatosEtapa(impo, 'modulacion', { fechaMod: hoy, resultado: 'rojo' }, editor)
    let o = await op()
    expect(o.proceso.estado.modulacion).toBe('rec')
    expect(o.semaforo).toBe('ROJO')
    expect((await dalListarOperaciones()).find((x) => x.id === impo)?.situacion).toBe('En reconocimiento')
    await documento(impo, 'modulacion', 'pedmod')
    await expect(etapas.completarEtapaProceso(impo, 'modulacion', admin)).rejects.toThrow(/Fecha de liberación/)
    await etapas.guardarDatosEtapa(impo, 'modulacion', { fechaLib: hoy, obsRec: 'Sin discrepancias' }, editor)
    await expect(etapas.completarEtapaProceso(impo, 'modulacion', admin)).rejects.toThrow(/Acta de Reconocimiento/)
    await documento(impo, 'modulacion', 'acta')
    await etapas.completarEtapaProceso(impo, 'modulacion', admin)
    o = await op()
    expect(o.proceso.estado.modulacion).toBe('ok')
    expect(o.eventos.some((e) => e.descripcion === 'Mercancía liberada tras reconocimiento')).toBe(true)
  })

  it('entrega y cierre: la operación se cierra, queda de solo lectura y se puede reabrir', async () => {
    await etapas.guardarDatosEtapa(impo, 'entrega', { fechaEntrega: hoy, lugar: 'Bodega del cliente' }, editor)
    await documento(impo, 'entrega', 'entrega')
    await etapas.completarEtapaProceso(impo, 'entrega', admin)
    await expect(etapas.completarEtapaProceso(impo, 'cierre', admin)).rejects.toThrow(/Factura y Cuenta de Gastos/)
    await documento(impo, 'cierre', 'cierre')
    await etapas.completarEtapaProceso(impo, 'cierre', admin)
    let o = await op()
    expect(o.estado).toBe('CERRADA')
    expect(o.avance.porcentaje).toBe(100)
    await expect(servicio.agregarCargo(impo, { tipo: 'OTRO', concepto: 'Tarde', monto: 10, moneda: 'MXN' }, admin)).rejects.toThrow('cerrada')
    await expect(etapas.guardarDatosEtapa(impo, 'entrega', { lugar: 'Otro' }, admin)).rejects.toThrow('cerrada')
    expect((await dalListarOperaciones()).find((x) => x.id === impo)?.situacion).toBe('Cerrada')
    await expect(etapas.reabrirOperacion(impo, editor)).rejects.toThrow('No tienes permiso')
    await etapas.reabrirOperacion(impo, admin)
    o = await op()
    expect(o.estado).toBe('EN_PROCESO')
    expect(o.proceso.estado.cierre).toBe('prc')
  })

  it('la bitácora registra a cada usuario', async () => {
    const o = await op()
    expect(o.eventos.some((e) => e.usuario === editor.nombre && e.descripcion.startsWith('Forwarder'))).toBe(true)
    expect(o.eventos.some((e) => e.descripcion === 'Operación cerrada')).toBe(true)
    expect(o.eventos.some((e) => e.descripcion === 'Operación reabierta')).toBe(true)
  })
})

describe('exportación por etapas', () => {
  it('tiene 6 etapas y la captura pide pedimento y pago', async () => {
    const id = await servicio.crearOperacion({ tipo: 'EXPO', medio: 'MARITIMO', aduana: 'Manzanillo', clavePedimento: 'A1', eta: null, folioManual: null, clienteId: directoId, importadorId: directoId }, admin)
    operaciones.push(id)
    const o = await op(id)
    expect(o.fases).toEqual(['Apertura de Referencia', 'Captura y Pago', 'Ingreso a Aduana', 'Semáforo', 'Carga y Salida del País', 'Cierre y Facturación'])
    // La exportación solo pide la factura en la apertura.
    await documento(id, 'apertura', 'factura')
    await etapas.completarEtapaProceso(id, 'apertura', admin)
    await expect(etapas.completarEtapaProceso(id, 'modulacion', admin)).rejects.toThrow('Primero completa la captura y el pago')
    await etapas.guardarDatosEtapa(id, 'captura', { ped: '261637116000124', pagoRealizado: 'Realizado', fechaPago: hoy }, admin)
    await servicio.agregarCargo(id, { tipo: 'CONTRIBUCION', concepto: 'DTA', monto: 500, moneda: 'MXN' }, admin)
    await documento(id, 'captura', 'pago')
    await etapas.completarEtapaProceso(id, 'captura', admin)
    expect((await op(id)).fases[(await op(id)).fase - 1]).toBe('Ingreso a Aduana')
  })
})
