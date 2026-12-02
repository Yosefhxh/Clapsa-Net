import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { desmarcarEncargosVencidos } from '@/features/clientes/servicio/encargos'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function compararSecretCron(token: string, cronSecret: string) {
  const tokenBuffer = Buffer.from(token)
  const secretBuffer = Buffer.from(cronSecret)

  if (tokenBuffer.length !== secretBuffer.length) {
    return false
  }

  return timingSafeEqual(tokenBuffer, secretBuffer)
}

function obtenerToken(headers: Headers) {
  const authorization = headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret) {
    return { valid: false as const, reason: 'CRON_SECRET no está configurado.' }
  }

  if (!authorization) {
    return { valid: false as const, reason: 'Falta el encabezado de autorización.' }
  }

  const bearerPrefix = 'Bearer '
  const token = authorization.startsWith(bearerPrefix)
    ? authorization.slice(bearerPrefix.length).trim()
    : authorization.trim()

  if (!token || !compararSecretCron(token, cronSecret)) {
    return { valid: false as const, reason: 'Token inválido.' }
  }

  return { valid: true as const }
}

export async function GET(request: Request) {
  const tokenValidation = obtenerToken(request.headers)

  if (!tokenValidation.valid) {
    return NextResponse.json(
      {
        success: false,
        message: tokenValidation.reason,
      },
      { status: 401 },
    )
  }

  try {
    const resultado = await desmarcarEncargosVencidos()

    console.log(
      JSON.stringify({
        event: 'cron.check-encargos.completed',
        timestamp: new Date().toISOString(),
        updatedCount: resultado.desmarcados.length,
        operacionesAvisadas: resultado.operaciones,
        clientes: resultado.desmarcados.map((c) => c.folio),
      }),
    )

    return NextResponse.json({
      success: true,
      message: 'Proceso de validación de encargos completado.',
      updatedCount: resultado.desmarcados.length,
    })
  } catch (error) {
    console.error('Error en cron check-encargos:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Ocurrió un error al ejecutar el cron de encargos.',
      },
      { status: 500 },
    )
  }
}
