import 'server-only';

import prisma from '@/shared/lib/prisma';
import { EstadoUsuario, Prisma, TipoUsuario, type Usuario } from '@prisma/client';

/** Campos seguros para enviar al navegador (nunca el hash de la contraseña). */
const camposPublicos = {
  id: true,
  nombre: true,
  correo: true,
  tipoUsuario: true,
  estado: true,
  fechaRegistro: true,
  ultimoAcceso: true,
} satisfies Prisma.UsuarioSelect;

export type UsuarioPublico = Prisma.UsuarioGetPayload<{ select: typeof camposPublicos }>;

/** Usuarios con la fecha de su último inicio de sesión. */
export async function dalObtenerUsuarios(): Promise<UsuarioPublico[]> {
  return prisma.usuario.findMany({ select: camposPublicos, orderBy: { fechaRegistro: 'desc' } });
}

export async function dalObtenerUsuarioPorId(id: number): Promise<UsuarioPublico | null> {
  return prisma.usuario.findUnique({ where: { id }, select: camposPublicos });
}

/** Incluye el hash: solo para verificar credenciales en el servidor. */
export async function dalBuscarUsuarioPorCorreo(correo: string): Promise<Usuario | null> {
  return prisma.usuario.findFirst({ where: { correo: { equals: correo, mode: 'insensitive' } } });
}

export async function dalContarAdminsActivos(): Promise<number> {
  return prisma.usuario.count({ where: { tipoUsuario: TipoUsuario.ADMIN, estado: EstadoUsuario.ACTIVO } });
}

export async function dalCrearUsuario(data: Prisma.UsuarioCreateInput): Promise<UsuarioPublico> {
  return prisma.usuario.create({ data, select: camposPublicos });
}

export async function dalActualizarUsuario(id: number, data: Prisma.UsuarioUpdateInput): Promise<UsuarioPublico> {
  return prisma.usuario.update({ where: { id }, data, select: camposPublicos });
}

export async function dalEliminarUsuario(id: number): Promise<void> {
  await prisma.usuario.delete({ where: { id } });
}

export interface MovimientoUsuario { accion: string; folio: string; fecha: string }

/** Últimos movimientos que registró cada usuario en las operaciones (solo lectura, para la tabla de usuarios). */
export async function dalActividadUsuarios(porUsuario = 2): Promise<Record<number, MovimientoUsuario[]>> {
  const eventos = await prisma.eventoOperacion.findMany({
    where: { usuarioId: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { usuarioId: true, descripcion: true, createdAt: true, trafico: { select: { referenciaAutomatica: true } } },
  });
  const res: Record<number, MovimientoUsuario[]> = {};
  for (const e of eventos) {
    const lista = (res[e.usuarioId!] ??= []);
    if (lista.length < porUsuario) lista.push({ accion: e.descripcion, folio: e.trafico.referenciaAutomatica, fecha: e.createdAt.toISOString() });
  }
  return res;
}


/** Cuántos movimientos ha registrado cada usuario en las operaciones (para su ficha). */
export async function dalConteoMovimientos(): Promise<Record<number, number>> {
  const grupos = await prisma.eventoOperacion.groupBy({ by: ['usuarioId'], where: { usuarioId: { not: null } }, _count: { _all: true } });
  return Object.fromEntries(grupos.map((g) => [g.usuarioId!, g._count._all]));
}
