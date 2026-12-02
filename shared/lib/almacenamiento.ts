import 'server-only'

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { get, put } from '@vercel/blob'
import { ErrorNegocio } from './resultado'

export const TAMANO_MAXIMO_BYTES = 5 * 1024 * 1024

const slug = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Valida que sea un PDF de hasta 5 MB. Lanza ErrorNegocio con un mensaje claro. */
export function validarPdf(archivo: unknown): File {
  if (!(archivo instanceof File) || archivo.size === 0) throw new ErrorNegocio('Selecciona un archivo PDF.')
  const esPdf = archivo.type === 'application/pdf' || archivo.name.toLowerCase().endsWith('.pdf')
  if (!esPdf) throw new ErrorNegocio('Solo se permiten archivos PDF.')
  if (archivo.size > TAMANO_MAXIMO_BYTES) throw new ErrorNegocio('El archivo pesa más de 5 MB.')
  return archivo
}

/** Prefijo de la ruta protegida que entrega los archivos (revisa la sesión antes). */
export const RUTA_ARCHIVOS = '/api/archivos/'

/** Carpeta local fuera de public/: en desarrollo, sin token, los archivos no se sirven sin sesión. */
export const CARPETA_LOCAL = path.join(process.cwd(), 'almacen')

/** Ruta interna válida: segmentos con letras, números, punto, guion y guion bajo (sin «..»). */
export function rutaValida(ruta: string): boolean {
  return ruta.length > 0 && ruta.length <= 400 && ruta.split('/').every((s) => /^[a-zA-Z0-9._-]+$/.test(s) && s !== '.' && s !== '..')
}

/**
 * Credenciales de Vercel Blob: el token de lectura y escritura o, como conecta Vercel los almacenes
 * nuevos, el id del almacén (BLOB_STORE_ID) con el token OIDC que Vercel da en cada despliegue. Con
 * cualquiera de las dos se usa Blob y el SDK elige la credencial; sin ninguna, la carpeta local.
 */
const conBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
/** Solo se pasa el token si existe; si no, el SDK usa OIDC + BLOB_STORE_ID. */
const credencial = () => (process.env.BLOB_READ_WRITE_TOKEN ? { token: process.env.BLOB_READ_WRITE_TOKEN } : {})

/**
 * Guarda el archivo como privado y devuelve la dirección con la que se abre en el sistema
 * (`/api/archivos/...`, que exige sesión). En Vercel va al almacén privado de Blob; en desarrollo,
 * sin credenciales de Blob, a la carpeta `almacen/` fuera de public.
 */
export async function guardarArchivo(archivo: File, carpeta: string, prefijo: string): Promise<string> {
  const nombre = archivo.name.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()
  const ruta = `${slug(carpeta)}/${slug(prefijo)}-${randomUUID()}-${nombre}`
  await guardarBytes(ruta, archivo, archivo.type || 'application/pdf')
  return RUTA_ARCHIVOS + ruta
}

/** Escribe el contenido en el almacén privado (Blob o carpeta local) con esa ruta interna. */
export async function guardarBytes(ruta: string, contenido: Blob | Buffer, tipo: string): Promise<void> {
  if (conBlob()) {
    await put(ruta, contenido, { access: 'private', ...credencial(), contentType: tipo, addRandomSuffix: false, allowOverwrite: true })
    return
  }
  if (process.env.NODE_ENV === 'production') throw new Error('No hay almacén de Blob conectado (BLOB_STORE_ID o BLOB_READ_WRITE_TOKEN).')
  const destino = path.join(CARPETA_LOCAL, ruta)
  await mkdir(path.dirname(destino), { recursive: true })
  await writeFile(destino, contenido instanceof Blob ? Buffer.from(await contenido.arrayBuffer()) : contenido)
}

/** Lee un archivo del almacén privado: su contenido y tipo, o null si no existe. */
export async function leerArchivo(ruta: string): Promise<{ cuerpo: ReadableStream | Buffer; tipo: string; tamano: number | null } | null> {
  if (conBlob()) {
    const r = await get(ruta, { access: 'private', ...credencial() })
    if (!r || r.statusCode !== 200 || !r.stream) return null
    return { cuerpo: r.stream, tipo: r.blob.contentType ?? 'application/octet-stream', tamano: r.blob.size ?? null }
  }
  try {
    const b = await readFile(path.join(CARPETA_LOCAL, ruta))
    return { cuerpo: b, tipo: tipoPorExtension(ruta), tamano: b.length }
  } catch {
    return null
  }
}

const TIPOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
const tipoPorExtension = (ruta: string) => TIPOS[ruta.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
