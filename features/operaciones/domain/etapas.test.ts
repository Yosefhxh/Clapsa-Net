import { describe, expect, it } from 'vitest'
import { ETAPAS, catalogoDocumentos, documentosPendientes, etapasCompletadas, permisoEtapa, requisitos, siguientePaso, type ProcesoOp } from './etapas'

const base = (extra: Partial<ProcesoOp> = {}): ProcesoOp => ({
  tipo: 'IMPO', medio: 'MARITIMO', creada: '2026-11-20', cerrada: false, tieneCliente: true, clienteForwarder: false, tieneImportador: true,
  actual: 0, estado: { apertura: 'prc' }, datos: {}, archivos: [], proforma: 0, ...extra,
})

describe('etapas de la maqueta', () => {
  it('importación tiene 8 y exportación 6', () => {
    expect(ETAPAS.IMPO.map((e) => e.n)).toEqual(['Apertura de Referencia', 'Arribo y Revalidación', 'Previo', 'Glosa y Clasificación', 'Proforma y Pago', 'Despacho y Semáforo', 'Entrega', 'Facturación y Cierre'])
    expect(ETAPAS.EXPO).toHaveLength(6)
  })
  it('la apertura pide cliente, factura, BL y lista de empaque, en ese orden', () => {
    const r = requisitos(base(), 0, '2026-11-29')
    expect(r.map((x) => x.t)).toEqual(['Cliente asignado', 'Factura Comercial', 'Conocimiento de Embarque (BL)', 'Lista de Empaque'])
    expect(r.filter((x) => x.ok)).toHaveLength(1)
  })
  it('las fechas no pueden ser futuras ni anteriores a la etapa previa', () => {
    const op = base({ datos: { arribo: { fechaArribo: '2026-12-05', revalidacion: 'Revalidado' } } })
    expect(requisitos(op, 1, '2026-11-29').some((x) => x.t.includes('posterior a hoy') && !x.ok)).toBe(true)
    const op2 = base({ datos: { arribo: { fechaArribo: '2026-11-10' } } })
    expect(requisitos(op2, 1, '2026-11-29').some((x) => x.t.includes('anterior a la apertura'))).toBe(true)
  })
  it('con incidencias en el previo las fotos son obligatorias', () => {
    const op = base({ datos: { previo: { fechaPrevio: '2026-11-22', incidencias: 'Sí', detalleInc: 'Faltan dos cajas' } } })
    expect(requisitos(op, 2, '2026-11-29').some((x) => x.cat === 'fotos')).toBe(true)
  })
  it('documentos pendientes y avance', () => {
    expect(documentosPendientes(base()).slice(0, 3).map((d) => d.cat)).toEqual(['factura', 'bl', 'pl'])
    expect(etapasCompletadas({ tipo: 'IMPO', cerrada: false, estado: { apertura: 'ok', arribo: 'ok' } })).toBe(2)
    expect(siguientePaso(base())).toBe('Completar apertura de referencia')
  })
})

describe('etapas especiales', () => {
  it('la proforma pide al menos un concepto, el pago y su fecha', () => {
    const op = base({ actual: 4, datos: { previo: { fechaPrevio: '2026-11-22' }, pago: { pagoRealizado: 'Realizado', fechaPago: '2026-11-23' } } })
    const r = requisitos(op, 4, '2026-11-29')
    expect(r.find((x) => x.t.startsWith('Al menos un concepto'))?.ok).toBe(false)
    expect(requisitos({ ...op, proforma: 49750 }, 4, '2026-11-29').filter((x) => !x.ok).map((x) => x.cat)).toEqual(['pago'])
  })
  it('con semáforo rojo pide liberación, reconocimiento y acta', () => {
    const op = base({ estado: { pago: 'ok' }, datos: { pago: { pagoRealizado: 'Realizado', fechaPago: '2026-11-23' }, modulacion: { fechaMod: '2026-11-24', resultado: 'rojo' } } })
    const t = requisitos(op, 5, '2026-11-29').map((x) => x.t)
    expect(t).toContain('Fecha de liberación capturada')
    expect(t).toContain('Acta de Reconocimiento')
  })
})

describe('catálogo de documentos (Configuración)', () => {
  it('lista lo que pide cada etapa con su requisito', () => {
    const impo = catalogoDocumentos('IMPO')
    expect(impo).toHaveLength(8)
    const apertura = impo[0].docs
    expect(apertura.filter((d) => d.obligatorio).map((d) => d.cat)).toEqual(['factura', 'pl', 'bl'])
    expect(apertura.find((d) => d.cat === 'otros')?.requisito).toBe('Opcional')
    expect(impo[2].docs.find((d) => d.cat === 'fotos')).toMatchObject({ requisito: 'Si hubo incidencias', formato: 'JPG, PNG o WEBP · 5 MB · varias' })
    expect(impo[5].docs.find((d) => d.cat === 'acta')?.requisito).toBe('Si el semáforo es rojo')
    const expo = catalogoDocumentos('EXPO')
    expect(expo).toHaveLength(6)
    expect(expo[0].docs.filter((d) => d.obligatorio).map((d) => d.cat)).toEqual(['factura'])
  })
})

describe('permisoEtapa', () => {
  it('pago y modulación (o captura y modulación) piden pedimento.gestionar; el cierre, cuenta.emitir; las demás, ninguno', () => {
    const mapa = (tipo: 'IMPO' | 'EXPO') => Object.fromEntries(ETAPAS[tipo].map((e) => [e.k, permisoEtapa(tipo, e.k)]))
    expect(mapa('IMPO')).toEqual({ apertura: null, arribo: null, previo: null, glosa: null, pago: 'pedimento.gestionar', modulacion: 'pedimento.gestionar', entrega: null, cierre: 'cuenta.emitir' })
    expect(mapa('EXPO')).toEqual({ apertura: null, captura: 'pedimento.gestionar', ingreso: null, modulacion: 'pedimento.gestionar', salida: null, cierre: 'cuenta.emitir' })
  })
})
