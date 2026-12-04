import type { TipoUsuario } from '@prisma/client'
import { PERMISOS, type Permiso } from '@/shared/auth/permisos'

/** Usuario tal como llega a la pantalla (sin contraseña). */
export interface UsuarioFila {
  id: number
  nombre: string
  correo: string
  tipoUsuario: TipoUsuario
  estado: 'ACTIVO' | 'INACTIVO'
  fechaRegistro: string
  ultimoAcceso: string | null
}

export const ROLES: Record<TipoUsuario, { nombre: string; corto: string; descripcion: string; tono: 'info' | 'ok' | 'alerta' | 'neutro' }> = {
  ADMIN: { nombre: 'Administrador', corto: 'Admin', descripcion: 'Usuarios y configuración; también puede operar. No aprueba documentos.', tono: 'info' },
  OPERADOR: { nombre: 'Operador', corto: 'Operador', descripcion: 'Opera: crea operaciones, avanza etapas, sube documentos y registra clientes y proveedores.', tono: 'ok' },
  CUMPLIMIENTO: { nombre: 'Cumplimiento', corto: 'Cumplimiento', descripcion: 'Revisa y aprueba o rechaza los documentos del expediente. No captura.', tono: 'alerta' },
  CONSULTA: { nombre: 'Consulta', corto: 'Consulta', descripcion: 'Solo Puede Ver la Información.', tono: 'neutro' },
}

/** Permisos efectivos de cada rol, tal como los resuelve el servidor (con los ajustes de Configuración). */
export type MatrizPermisos = Record<TipoUsuario, Permiso[]>

/** Lo que puede hacer un rol, con los nombres legibles de cada permiso. */
export function permisosDeRol(rol: TipoUsuario, matriz: MatrizPermisos): string[] {
  return matriz[rol].map((p) => PERMISOS[p].nombre)
}

/** Mismas reglas que valida el servidor al guardar la contraseña. */
export const REGLAS_PASSWORD: [string, (x: string) => boolean][] = [
  ['Mínimo 10 caracteres', (x) => x.length >= 10],
  ['Una mayúscula', (x) => /[A-Z]/.test(x)],
  ['Una minúscula', (x) => /[a-z]/.test(x)],
  ['Un número', (x) => /\d/.test(x)],
]

/** Contraseña aleatoria de 14 caracteres que cumple las reglas (sin caracteres que se confunden). */
export function generarPassword(): string {
  const M = 'ABCDEFGHJKLMNPQRSTUVWXYZ', m = 'abcdefghijkmnpqrstuvwxyz', d = '23456789', todo = M + m + d
  const azar = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  const letra = (s: string) => s[azar(s.length)]
  const c = [letra(M), letra(m), letra(d), ...Array.from({ length: 11 }, () => letra(todo))]
  for (let i = c.length - 1; i > 0; i--) { const j = azar(i + 1); [c[i], c[j]] = [c[j], c[i]] }
  return c.join('')
}
