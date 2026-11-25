import { describe, expect, it } from 'vitest'
import { ACOMODO_INICIAL, geometria, intercambiar, mostrar, normalizarAcomodo, ocultar, ocultos } from './panel'

describe('Panel de control', () => {
  it('normaliza lo guardado: descarta widgets desconocidos y repetidos', () => {
    expect(normalizarAcomodo(null)).toEqual(ACOMODO_INICIAL)
    expect(normalizarAcomodo({ s1: 'x', s2: 'tareas', s3: 'tareas', s4: null, s5: 'act' })).toEqual({ s1: null, s2: 'tareas', s3: null, s4: null, s5: 'act' })
    expect(normalizarAcomodo({ s1: 'nada' })).toEqual(ACOMODO_INICIAL)
  })

  it('con todo visible: franja arriba y abajo, grande a la izquierda y dos medianos', () => {
    const g = geometria(ACOMODO_INICIAL)
    expect(g.areas).toBe('"s1 s1" "s2 s3" "s2 s4" "s5 s5"')
    expect(g.tam).toEqual({ s1: 'franja', s2: 'grande', s3: 'mediano', s4: 'mediano', s5: 'franja' })
  })

  it('si se oculta un mediano, el otro crece a grande', () => {
    const g = geometria(ocultar(ACOMODO_INICIAL, 'semana'))
    expect(g.areas).toBe('"s1 s1" "s2 s4" "s5 s5"')
    expect(g.tam.s4).toBe('grande')
  })

  it('intercambia, oculta y vuelve a mostrar en el primer lugar libre', () => {
    const a = intercambiar(ACOMODO_INICIAL, 's1', 's2')
    expect([a.s1, a.s2]).toEqual(['tareas', 'flujo'])
    const b = ocultar(a, 'flujo')
    expect(ocultos(b)).toEqual(['flujo'])
    expect(mostrar(b, 'flujo').s2).toBe('flujo')
  })
})
