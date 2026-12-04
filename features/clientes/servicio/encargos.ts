import 'server-only'
import { TipoEvento } from '@prisma/client'
import prisma from '@/shared/lib/prisma'

/** Formato dd/mm/aaaa en hora de México. */
const fecha = (d: Date) => d.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: '2-digit', month: '2-digit', year: 'numeric' })

/**
 * Desmarca el encargo conferido de los clientes (directos y forwarders) cuya vigencia ya terminó.
 * La vigencia se guarda al final de su último día en hora de México, así que vence cuando ya pasó.
 * En cada operación abierta de ese cliente (como cliente o como importador) queda el aviso en la bitácora.
 */
export async function desmarcarEncargosVencidos(ahora = new Date()) {
  return prisma.$transaction(async (tx) => {
    const vencidos = await tx.cliente.findMany({
      where: { encargoConferido: true, fechaVigenciaEncargo: { not: null, lt: ahora } },
      select: { id: true, folio: true, razonSocial: true, fechaVigenciaEncargo: true },
    })
    if (!vencidos.length) return { desmarcados: [] as typeof vencidos, operaciones: 0 }

    await tx.cliente.updateMany({ where: { id: { in: vencidos.map((c) => c.id) } }, data: { encargoConferido: false } })

    let operaciones = 0
    for (const c of vencidos) {
      const abiertas = await tx.trafico.findMany({
        where: { cerradaEn: null, OR: [{ clienteId: c.id }, { importadorId: c.id }] },
        select: { id: true },
      })
      if (!abiertas.length) continue
      await tx.eventoOperacion.createMany({
        data: abiertas.map((t) => ({
          traficoId: t.id,
          usuarioId: null,
          tipo: TipoEvento.ASIGNACION,
          descripcion: `Encargo conferido de ${c.folio} vencido el ${fecha(c.fechaVigenciaEncargo!)}: se desmarcó automáticamente`,
          campo: 'Encargo conferido',
          valorAnterior: 'Vigente',
          valorNuevo: 'Vencido',
        })),
      })
      operaciones += abiertas.length
    }
    return { desmarcados: vencidos, operaciones }
  })
}
