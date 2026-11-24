import { describe, expect, it } from 'vitest'
import { esHoy, formatoAcceso, tituloPalabras } from './formato'

// 11/11/2026 12:00 en Ciudad de México (UTC-6).
const ahora = '2026-11-11T18:00:00Z'

describe('formatoAcceso', () => {
  it('dice Nunca sin fecha', () => expect(formatoAcceso(null, ahora)).toBe('Nunca'))
  it('hoy y ayer con hora de México', () => {
    expect(formatoAcceso('2026-11-11T15:12:00Z', ahora)).toBe('Hoy 9:12')
    expect(formatoAcceso('2026-11-11T00:03:00Z', ahora)).toBe('Ayer 18:03')
  })
  it('fecha corta cuando es más antiguo', () => expect(formatoAcceso('2026-10-12T18:00:00Z', ahora)).toBe('12/10/2026'))
  it('esHoy respeta la zona horaria', () => {
    expect(esHoy('2026-11-11T07:00:00Z', ahora)).toBe(true)
    expect(esHoy('2026-11-11T05:00:00Z', ahora)).toBe(false)
  })
})

describe('tituloPalabras', () => {
  it('pone mayúscula en cada palabra y deja en minúscula las cortas', () => {
    expect(tituloPalabras('Por pagar pedimento')).toBe('Por Pagar Pedimento')
    expect(tituloPalabras('En espera de cliente')).toBe('En Espera de Cliente')
    expect(tituloPalabras('Pagos a terceros')).toBe('Pagos a Terceros')
  })
  it('respeta siglas, números, correos y frases largas', () => {
    expect(tituloPalabras('Pedimento IMPO 2026')).toBe('Pedimento IMPO 2026')
    expect(tituloPalabras('admin@clapsa.mx activo')).toBe('admin@clapsa.mx Activo')
    const larga = 'Abre la primera con nueva operación arriba a la derecha'
    expect(tituloPalabras(larga)).toBe(larga)
  })
})

