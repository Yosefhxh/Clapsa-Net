import { describe, expect, it } from 'vitest'
import { LISTA_PERMISOS, permisosPorDefecto, resolverPermisos, usuarioPuede } from './permisos'

describe('resolverPermisos', () => {
  it('sin ajustes usa los valores por omisión', () => {
    expect(resolverPermisos('OPERADOR', [])).toEqual(permisosPorDefecto('OPERADOR'))
    expect(resolverPermisos('CONSULTA', [])).toEqual(['operaciones.ver'])
    expect(resolverPermisos('CUMPLIMIENTO', [])).toEqual(['operaciones.ver', 'documentos.aprobar', 'bitacora.ver'])
  })
  it('el administrador tiene todos menos aprobar documentos, aunque se guarde lo contrario', () => {
    expect(resolverPermisos('ADMIN', [{ permiso: 'usuarios.gestionar', permitido: false }])).toEqual(LISTA_PERMISOS.filter((p) => p !== 'documentos.aprobar'))
  })
  it('quien captura no aprueba: aprobar documentos no se le puede dar a otro rol', () => {
    expect(resolverPermisos('OPERADOR', [{ permiso: 'documentos.aprobar', permitido: true }])).not.toContain('documentos.aprobar')
    expect(resolverPermisos('CUMPLIMIENTO', [{ permiso: 'documentos.aprobar', permitido: false }])).toContain('documentos.aprobar')
  })
  it('aplica los ajustes guardados y nunca quita el permiso base', () => {
    const r = resolverPermisos('CONSULTA', [
      { permiso: 'documentos.revisar', permitido: true },
      { permiso: 'operaciones.ver', permitido: false },
      { permiso: 'permiso.inventado', permitido: true },
    ])
    expect(r).toEqual(['operaciones.ver', 'documentos.revisar'])
    expect(resolverPermisos('OPERADOR', [{ permiso: 'catalogos.editar', permitido: false }])).not.toContain('catalogos.editar')
  })
  it('usuarioPuede revisa los permisos resueltos del usuario', () => {
    expect(usuarioPuede({ permisos: ['operaciones.ver'] }, 'operaciones.operar')).toBe(false)
    expect(usuarioPuede({ permisos: ['operaciones.ver', 'operaciones.operar'] }, 'operaciones.operar')).toBe(true)
  })
})
