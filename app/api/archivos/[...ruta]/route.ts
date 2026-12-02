import { obtenerUsuarioActual } from '@/shared/auth/session'
import { usuarioPuede } from '@/shared/auth/permisos'
import { leerArchivo, rutaValida } from '@/shared/lib/almacenamiento'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Entrega un archivo del almacén privado (constancias, encargos, documentos de etapas, facturas de gastos)
 * solo a usuarios con sesión vigente y permiso para ver operaciones. Sin sesión responde 401.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  const usuario = await obtenerUsuarioActual()
  if (!usuario) return new Response('Inicia sesión para ver este archivo.', { status: 401 })
  if (!usuarioPuede(usuario, 'operaciones.ver')) return new Response('Sin permiso.', { status: 403 })

  const { ruta: partes } = await params
  const ruta = partes.join('/')
  if (!rutaValida(ruta)) return new Response('Archivo no válido.', { status: 400 })

  const archivo = await leerArchivo(ruta)
  if (!archivo) return new Response('El archivo no existe.', { status: 404 })

  const nombre = ruta.split('/').pop()!
  const cuerpo: BodyInit = Buffer.isBuffer(archivo.cuerpo) ? new Uint8Array(archivo.cuerpo) : archivo.cuerpo
  return new Response(cuerpo, {
    headers: {
      'Content-Type': archivo.tipo,
      ...(archivo.tamano != null ? { 'Content-Length': String(archivo.tamano) } : {}),
      'Content-Disposition': `inline; filename="${nombre}"`,
      // Solo en el navegador de quien lo pidió; nunca en cachés compartidas.
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
