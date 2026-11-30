import prisma from '../shared/lib/prisma'
import {
  EstadoUsuario,
  TipoUsuario,
} from '@prisma/client'
import { hashearPassword } from '../shared/auth/password'

const aduanas = [
  { clave: '160', nombre: 'Manzanillo' },
  { clave: '510', nombre: 'Lázaro Cárdenas' },
  { clave: '430', nombre: 'Veracruz' },
  { clave: '810', nombre: 'Altamira' },
  { clave: '240', nombre: 'Nuevo Laredo' },
  { clave: '470', nombre: 'CDMX AICM' },
]

const clavesPedimento = [
  { clave: 'A1', descripcion: 'Importación o exportación definitiva', aplicaImpo: true, aplicaExpo: true, activa: true },
  { clave: 'IN', descripcion: 'Importación temporal (IMMEX)', aplicaImpo: true, aplicaExpo: false, activa: false },
  { clave: 'RT', descripcion: 'Retorno de mercancía', aplicaImpo: false, aplicaExpo: true, activa: false },
]

const alertas = [
  { clave: 'sin_cliente', nombre: 'Operación sin cliente', descripcion: 'Operaciones abiertas que aún no tienen cliente e importador.' },
  { clave: 'proximo_arribo', nombre: 'ETA próxima', descripcion: 'Operaciones con arribo en las próximas 48 horas.' },
  { clave: 'pedimento_por_pagar', nombre: 'Pedimento por pagar', descripcion: 'Pedimentos validados que no se han pagado.' },
  { clave: 'semaforo_rojo', nombre: 'Semáforo rojo', descripcion: 'Mercancía en reconocimiento aduanero.' },
  { clave: 'documento_rechazado', nombre: 'Documento rechazado', descripcion: 'Documentos rechazados que esperan una nueva versión.' },
  { clave: 'encargo_por_vencer', nombre: 'Encargo conferido por vencer', descripcion: 'Clientes cuyo encargo vence en 30 días o menos.' },
]

async function sembrarAdministrador() {
  const correo = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.SEED_ADMIN_PASSWORD
  if (!correo || !password) {
    console.log('Sin SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD: no se crea administrador.')
    return
  }
  const existente = await prisma.usuario.findUnique({ where: { correo } })
  if (existente) return
  await prisma.usuario.create({
    data: {
      nombre: process.env.SEED_ADMIN_NAME?.trim() || 'Administrador',
      correo,
      passwordHash: await hashearPassword(password),
      tipoUsuario: TipoUsuario.ADMIN,
      estado: EstadoUsuario.ACTIVO,
    },
  })
  console.log(`Administrador creado: ${correo}`)
}

async function main() {
  for (const aduana of aduanas) {
    await prisma.aduana.upsert({ where: { clave: aduana.clave }, update: {}, create: aduana })
  }
  for (const clave of clavesPedimento) {
    await prisma.clavePedimento.upsert({ where: { clave: clave.clave }, update: {}, create: clave })
  }
  for (const alerta of alertas) {
    await prisma.alertaConfig.upsert({ where: { clave: alerta.clave }, update: {}, create: alerta })
  }
  await prisma.configuracionAgencia.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } })
  await sembrarAdministrador()
  console.log(`Seed completado: ${aduanas.length} aduanas.`)
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando seed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
