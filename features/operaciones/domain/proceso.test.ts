import { describe, expect, it } from 'vitest'
import { FASES, columnaTablero, estadoOperacion, segmentosFase, type OperacionTablero } from './proceso'

describe('estadoOperacion', () => {
  it('sin cliente o importador queda en espera; cerrada manda', () => {
    expect(estadoOperacion({ tieneCliente: false, tieneImportador: false, cerrada: false })).toBe('EN_ESPERA_CLIENTE')
    expect(estadoOperacion({ tieneCliente: true, tieneImportador: false, cerrada: false })).toBe('EN_ESPERA_CLIENTE')
    expect(estadoOperacion({ tieneCliente: true, tieneImportador: true, cerrada: false })).toBe('EN_PROCESO')
    expect(estadoOperacion({ tieneCliente: false, tieneImportador: false, cerrada: true })).toBe('CERRADA')
  })
})

describe('FASES', () => {
  it('son las etapas de la maqueta: 8 en importación y 6 en exportación', () => {
    expect(FASES.IMPO).toHaveLength(8)
    expect(FASES.EXPO).toHaveLength(6)
    expect(FASES.EXPO[1]).toBe('Captura y Pago')
  })
})

describe('columnaTablero', () => {
  const op = (tipo: 'IMPO' | 'EXPO', fase: number, extra: Partial<OperacionTablero> = {}) =>
    columnaTablero({ tipo, fase, estado: 'EN_PROCESO', modulacion: null, ...extra })

  it('sin cliente va a espera y las cerradas no van en el tablero', () => {
    expect(op('IMPO', 3, { estado: 'EN_ESPERA_CLIENTE' })).toBe('espera')
    expect(op('IMPO', 8, { estado: 'CERRADA' })).toBeNull()
  })
  it('el semáforo manda: rojo a reconocimiento, completado a desaduanado', () => {
    expect(op('IMPO', 6, { modulacion: 'rec' })).toBe('reconocimiento')
    expect(op('EXPO', 5, { modulacion: 'ok' })).toBe('desaduanado')
  })
  it('importación por etapa (8, como la maqueta)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((f) => op('IMPO', f))).toEqual(['transito', 'transito', 'previo', 'pedimento', 'pedimento', 'pedimento', 'desaduanado', 'desaduanado'])
  })
  it('exportación por etapa (6, como la maqueta)', () => {
    expect([1, 2, 3, 4, 5, 6].map((f) => op('EXPO', f))).toEqual(['previo', 'pedimento', 'transito', 'transito', 'desaduanado', 'desaduanado'])
  })
})

describe('segmentosFase', () => {
  it('marca completadas, la actual y el reconocimiento', () => {
    expect(segmentosFase({ tipo: 'EXPO', fase: 3, estado: 'EN_PROCESO', modulacion: null })).toEqual(['ok', 'ok', 'act', '', '', ''])
    expect(segmentosFase({ tipo: 'IMPO', fase: 6, estado: 'EN_PROCESO', modulacion: 'rec' })[5]).toBe('rec')
    expect(segmentosFase({ tipo: 'IMPO', fase: 8, estado: 'CERRADA', modulacion: 'ok' }).every((s) => s === 'ok')).toBe(true)
  })
})
