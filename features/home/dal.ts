import 'server-only';
import prisma from '@/shared/lib/prisma';

export interface MovimientoReciente {
  id: string;
  accion: string;
  usuario: string | null;
  folio: string;
  operacionId: string;
  fecha: string;
}

/** Últimos movimientos de la bitácora de todas las operaciones, para «Actividad reciente». */
export async function dalActividadReciente(cuantos = 12): Promise<MovimientoReciente[]> {
  const eventos = await prisma.eventoOperacion.findMany({
    orderBy: { createdAt: 'desc' },
    take: cuantos,
    select: { id: true, descripcion: true, createdAt: true, usuario: { select: { nombre: true } }, trafico: { select: { id: true, referenciaAutomatica: true } } },
  });
  return eventos.map((e) => ({ id: e.id, accion: e.descripcion, usuario: e.usuario?.nombre ?? null, folio: e.trafico.referenciaAutomatica, operacionId: e.trafico.id, fecha: e.createdAt.toISOString() }));
}
