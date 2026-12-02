/**
 * Migra los archivos ya subidos al almacén privado y cambia sus enlaces a la ruta protegida /api/archivos/...
 *
 *   npm run archivos:privados                  → simulación: muestra qué haría, no cambia nada
 *   npm run archivos:privados -- --aplicar     → copia los archivos, actualiza la base y anota los originales
 *                                                en almacen-migracion.json
 *   npm run archivos:privados -- --borrar-originales → después de verificar en la app, borra los originales
 *                                                públicos anotados en ese archivo
 *
 * Origen: /uploads/... (public/uploads, desarrollo) o enlaces públicos de Vercel Blob (producción).
 * Destino: con BLOB_READ_WRITE_TOKEN, el almacén privado de Vercel Blob (ese token debe ser del almacén
 * PRIVADO nuevo); sin token, la carpeta almacen/. Para borrar los blobs públicos originales se necesita el
 * token del almacén anterior en BLOB_TOKEN_ANTERIOR.
 * Contra una base que no sea local exige además --produccion.
 */
import 'dotenv/config'
import { mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { del, put } from '@vercel/blob'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const RUTA = '/api/archivos/'
const args = new Set(process.argv.slice(2))
const aplicar = args.has('--aplicar'), borrar = args.has('--borrar-originales')
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL no está configurada.')
const host = new URL(url).hostname
if (aplicar && !['localhost', '127.0.0.1'].includes(host) && !args.has('--produccion')) {
  throw new Error(`La base no es local (${host}). Si es a propósito, agrega --produccion.`)
}
const token = process.env.BLOB_READ_WRITE_TOKEN
// En Vercel los almacenes nuevos se conectan con BLOB_STORE_ID + VERCEL_OIDC_TOKEN (vercel env pull los trae).
const conBlob = !!(token || process.env.BLOB_STORE_ID)
const prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url })) })

const valida = (r: string) => r.length > 0 && r.length <= 400 && r.split('/').every((s) => /^[a-zA-Z0-9._-]+$/.test(s) && s !== '..' && s !== '.')
const TIPOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
const tipo = (r: string) => TIPOS[r.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

/** De dónde sale el archivo y con qué ruta interna queda. */
function origen(v: string): { ruta: string; local?: string; remoto?: string } | null {
  if (v.startsWith('/uploads/')) { const ruta = v.slice('/uploads/'.length); return { ruta, local: path.join(process.cwd(), 'public', 'uploads', ruta) } }
  if (/^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(v)) return { ruta: decodeURIComponent(new URL(v).pathname.slice(1)), remoto: v }
  return null
}

async function leer(o: { local?: string; remoto?: string }): Promise<Buffer> {
  if (o.local) return readFile(o.local)
  const r = await fetch(o.remoto!)
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

async function escribir(ruta: string, datos: Buffer) {
  if (conBlob) { await put(ruta, datos, { access: 'private', ...(token ? { token } : {}), contentType: tipo(ruta), addRandomSuffix: false, allowOverwrite: true }); return }
  const destino = path.join(process.cwd(), 'almacen', ruta)
  await mkdir(path.dirname(destino), { recursive: true })
  await writeFile(destino, datos)
}

type Ref = { tabla: string; id: string | number; campo: string; valor: string; guardar: (nuevo: string) => Promise<unknown> }

async function referencias(): Promise<Ref[]> {
  const out: Ref[] = []
  for (const c of await prisma.cliente.findMany({ select: { id: true, pdfConstanciaUrl: true, pdfEncargoUrl: true } })) {
    if (c.pdfConstanciaUrl) out.push({ tabla: 'Cliente', id: c.id, campo: 'pdfConstanciaUrl', valor: c.pdfConstanciaUrl, guardar: (v) => prisma.cliente.update({ where: { id: c.id }, data: { pdfConstanciaUrl: v } }) })
    if (c.pdfEncargoUrl) out.push({ tabla: 'Cliente', id: c.id, campo: 'pdfEncargoUrl', valor: c.pdfEncargoUrl, guardar: (v) => prisma.cliente.update({ where: { id: c.id }, data: { pdfEncargoUrl: v } }) })
  }
  for (const p of await prisma.proveedores.findMany({ where: { pdfConstanciaUrl: { not: null } }, select: { id: true, pdfConstanciaUrl: true } })) {
    out.push({ tabla: 'Proveedores', id: p.id, campo: 'pdfConstanciaUrl', valor: p.pdfConstanciaUrl!, guardar: (v) => prisma.proveedores.update({ where: { id: p.id }, data: { pdfConstanciaUrl: v } }) })
  }
  for (const a of await prisma.archivoEtapa.findMany({ select: { id: true, url: true } })) {
    out.push({ tabla: 'ArchivoEtapa', id: a.id, campo: 'url', valor: a.url, guardar: (v) => prisma.archivoEtapa.update({ where: { id: a.id }, data: { url: v } }) })
  }
  for (const g of await prisma.gastoTercero.findMany({ where: { facturaUrl: { not: null } }, select: { id: true, facturaUrl: true } })) {
    out.push({ tabla: 'GastoTercero', id: g.id, campo: 'facturaUrl', valor: g.facturaUrl!, guardar: (v) => prisma.gastoTercero.update({ where: { id: g.id }, data: { facturaUrl: v } }) })
  }
  return out
}

const BITACORA = path.join(process.cwd(), 'almacen-migracion.json')

/** Borra los originales públicos anotados al migrar (archivos locales y blobs del almacén anterior). */
async function borrarOriginales() {
  const lista: { local?: string; remoto?: string }[] = JSON.parse(await readFile(BITACORA, 'utf8').catch(() => '[]'))
  if (!lista.length) { console.log('No hay originales anotados: primero corre la migración con --aplicar.'); return }
  for (const o of lista) if (o.local) await unlink(o.local).catch(() => {})
  const remotos = lista.flatMap((o) => (o.remoto ? [o.remoto] : []))
  if (remotos.length) {
    if (!process.env.BLOB_TOKEN_ANTERIOR) throw new Error('Falta BLOB_TOKEN_ANTERIOR (token del almacén público anterior).')
    for (let i = 0; i < remotos.length; i += 100) await del(remotos.slice(i, i + 100), { token: process.env.BLOB_TOKEN_ANTERIOR })
  }
  await rm(BITACORA)
  console.log(`Originales borrados: ${lista.length} (${lista.length - remotos.length} locales, ${remotos.length} en Vercel Blob).`)
}

async function main() {
  if (borrar && !aplicar) return borrarOriginales()
  console.log(`${aplicar ? 'APLICANDO' : 'SIMULACIÓN'} · base ${host} · destino ${conBlob ? 'Vercel Blob privado' : 'carpeta almacen/'}`)
  const refs = await referencias()
  const res = { yaPrivados: 0, migrados: 0, errores: 0, desconocidos: 0 }
  const originales: { local?: string; remoto?: string }[] = []
  for (const r of refs) {
    if (r.valor.startsWith(RUTA)) { res.yaPrivados++; continue }
    const o = origen(r.valor)
    if (!o || !valida(o.ruta)) { res.desconocidos++; console.log(`  ? ${r.tabla}#${r.id}.${r.campo}: enlace no reconocido, se deja igual (${r.valor.slice(0, 80)})`); continue }
    try {
      const datos = await leer(o)
      if (aplicar) { await escribir(o.ruta, datos); await r.guardar(RUTA + o.ruta); originales.push(o) }
      res.migrados++
      console.log(`  ✓ ${r.tabla}#${r.id}.${r.campo} → ${RUTA}${o.ruta} (${Math.round(datos.length / 1024)} KB)`)
    } catch (e) {
      res.errores++
      console.log(`  ✗ ${r.tabla}#${r.id}.${r.campo}: ${(e as Error).message} (se deja igual)`)
    }
  }
  if (aplicar && originales.length) {
    const previos: unknown[] = JSON.parse(await readFile(BITACORA, 'utf8').catch(() => '[]'))
    await writeFile(BITACORA, JSON.stringify([...previos, ...originales], null, 2))
    console.log(`  Originales anotados en ${path.basename(BITACORA)}: verifica en la app y luego corre --borrar-originales.`)
  }
  console.log(`Resultado: ${res.migrados} ${aplicar ? 'migrados' : 'por migrar'} · ${res.yaPrivados} ya privados · ${res.errores} con error · ${res.desconocidos} no reconocidos`)
}

main().finally(() => prisma.$disconnect())
