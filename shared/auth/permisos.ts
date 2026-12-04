import type { TipoUsuario } from '@prisma/client'

/**
 * Permisos del sistema y lo que trae cada rol por omisión. Operador, Cumplimiento y Consulta se
 * pueden ajustar en Configuración (tabla PermisoRol); el Administrador siempre tiene todos menos
 * aprobar documentos. Separación de funciones: quien captura no aprueba, así que aprobar documentos
 * es solo de Cumplimiento y no se puede dar a un rol que captura.
 */
export const PERMISOS = {
  'operaciones.ver': { nombre: 'Ver operaciones', descripcion: 'Entrar al sistema y consultar operaciones, su estatus, tiempos por etapa, clientes y proveedores.', grupo: 'Operaciones', roles: ['ADMIN', 'OPERADOR', 'CUMPLIMIENTO', 'CONSULTA'] },
  'operaciones.operar': { nombre: 'Crear operaciones, asignar cliente y avanzar etapas', descripcion: 'Abre expedientes nuevos, edita contenedores, elige cliente e importador y avanza el proceso.', grupo: 'Operaciones', roles: ['ADMIN', 'OPERADOR'] },
  'documentos.revisar': { nombre: 'Subir y quitar documentos de las etapas', descripcion: 'Sube los documentos que pide cada etapa del proceso (factura, BL, fotos del previo…) y quita los que estén mal.', grupo: 'Operaciones', roles: ['ADMIN', 'OPERADOR'] },
  'documentos.aprobar': { nombre: 'Aprobar o rechazar documentos', descripcion: 'Revisa el expediente: sin aprobación, un documento obligatorio no permite completar la etapa (Regla 1.4.14). Nadie aprueba lo que él mismo subió.', grupo: 'Operaciones', roles: ['CUMPLIMIENTO'] },
  'bitacora.ver': { nombre: 'Ver la bitácora', descripcion: 'Consulta la bitácora de cambios de cada operación y la actividad reciente.', grupo: 'Operaciones', roles: ['ADMIN', 'OPERADOR', 'CUMPLIMIENTO'] },
  'pasos.reabrir': { nombre: 'Reabrir operaciones cerradas', descripcion: 'Regresa la operación a la etapa de cierre para modificarla; queda en la bitácora.', grupo: 'Operaciones', roles: ['ADMIN'] },
  'pedimento.gestionar': { nombre: 'Validar y pagar pedimento, modular', descripcion: 'Valida el pedimento, registra el pago y la modulación.', grupo: 'Pedimento y cobranza', roles: ['ADMIN'] },
  'cuenta.emitir': { nombre: 'Capturar cargos y emitir la cuenta de gastos', descripcion: 'Arma la cuenta de gastos y cierra la operación.', grupo: 'Pedimento y cobranza', roles: ['ADMIN'] },
  'catalogos.editar': { nombre: 'Registrar y editar clientes y proveedores', descripcion: 'Altas con la Constancia de Situación Fiscal y cambios en Clientes y Proveedores.', grupo: 'Catálogos', roles: ['ADMIN', 'OPERADOR'] },
  'catalogos.eliminar': { nombre: 'Dar de baja clientes y proveedores', descripcion: 'Marca inactivos o reactiva clientes y proveedores.', grupo: 'Catálogos', roles: ['ADMIN'] },
  'usuarios.gestionar': { nombre: 'Administrar usuarios', descripcion: 'Altas, bajas, roles y restablecer contraseñas.', grupo: 'Sistema', roles: ['ADMIN'] },
  'configuracion.editar': { nombre: 'Cambiar la configuración', descripcion: 'Agencia, aduanas, proceso, documentos y alertas.', grupo: 'Sistema', roles: ['ADMIN'] },
} as const satisfies Record<string, { nombre: string; descripcion: string; grupo: string; roles: readonly TipoUsuario[] }>

export type Permiso = keyof typeof PERMISOS

export const LISTA_PERMISOS = Object.keys(PERMISOS) as Permiso[]

/** Sin este permiso nadie puede usar el sistema: siempre está activo. */
export const PERMISOS_BASE: Permiso[] = ['operaciones.ver']

/**
 * Permisos que no se ajustan en Configuración: administrar usuarios es solo del Administrador (RF-03)
 * y aprobar documentos, solo de Cumplimiento (quien captura no aprueba).
 */
export const PERMISOS_FIJOS: Permiso[] = ['usuarios.gestionar', 'documentos.aprobar']

export const esPermiso = (p: string): p is Permiso => p in PERMISOS

/** Lo que trae el rol por omisión (antes de los ajustes de Configuración). */
export function tienePermiso(rol: TipoUsuario | string, permiso: Permiso): boolean {
  return (PERMISOS[permiso].roles as readonly string[]).includes(rol)
}

export function permisosPorDefecto(rol: TipoUsuario): Permiso[] {
  return LISTA_PERMISOS.filter((p) => tienePermiso(rol, p))
}

/**
 * Permisos efectivos de un rol: los ajustes guardados y, para lo que no tenga ajuste, el valor
 * por omisión. El Administrador tiene todos menos los fijos de otro rol; los permisos base y los
 * fijos no se pueden cambiar.
 */
export function resolverPermisos(rol: TipoUsuario, ajustes: { permiso: string; permitido: boolean }[]): Permiso[] {
  if (rol === 'ADMIN') return LISTA_PERMISOS.filter((p) => tienePermiso(rol, p) || !PERMISOS_FIJOS.includes(p))
  const guardado = new Map(ajustes.filter((a) => esPermiso(a.permiso)).map((a) => [a.permiso as Permiso, a.permitido]))
  return LISTA_PERMISOS.filter((p) => PERMISOS_BASE.includes(p) || (PERMISOS_FIJOS.includes(p) ? tienePermiso(rol, p) : guardado.get(p) ?? tienePermiso(rol, p)))
}

/** Si el usuario en sesión tiene el permiso (sus permisos se resuelven en el servidor). */
export function usuarioPuede(usuario: { permisos: readonly Permiso[] }, permiso: Permiso): boolean {
  return usuario.permisos.includes(permiso)
}
