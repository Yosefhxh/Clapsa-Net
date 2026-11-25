import 'server-only';

import type { HitoOperativo, TipoProveedor } from '@prisma/client';
import prisma from '@/shared/lib/prisma';
import type { ProveedorParaPaso } from '../types';

export interface ProveedorVista {
  id: number;
  razonSocial: string;
  tipoProveedor: TipoProveedor;
  rfc: string;
  correo: string;
  telefono: string;
  direccion: string;
  fuenteAlta: 'MANUAL' | 'CONSTANCIA';
  fechaAlta: string;
  aduanas: string[];
  estado: 'ACTIVO' | 'INACTIVO';
  pdfConstanciaUrl: string | null;
  servicios: { pasoId: string; clave: HitoOperativo; nombre: string; tarifa: number | null }[];
  operacionesActivas: number;
  serviciosEsteAnio: number;
  /** Total que se le ha asignado en operaciones y en cuántas operaciones distintas. */
  uso: { pagado: number; operaciones: number };
  /** Su asignación más reciente con costo. */
  ultimaAsignacion: { folio: string; servicio: string; monto: number; fecha: string } | null;
  /** Uso de cada servicio (por nombre): en cuántas operaciones, cuánto se ha pagado y cuándo fue el último. */
  usoPorServicio: Record<string, { operaciones: number; total: number; ultimo: string | null }>;
}

/** Proveedores con sus servicios y uso en operaciones. */
export async function dalObtenerProveedores(): Promise<ProveedorVista[]> {
  const inicioAnio = new Date(new Date().getFullYear(), 0, 1);
  const proveedores = await prisma.proveedores.findMany({
    orderBy: { id: 'desc' },
    include: {
      servicios: { include: { paso: { select: { clave: true, nombre: true, orden: true } } } },
      traficoPasos: {
        select: { createdAt: true, updatedAt: true, costo: true, traficoId: true, paso: { select: { nombre: true } }, trafico: { select: { cerradaEn: true, referenciaAutomatica: true } } },
      },
    },
  });
  return proveedores.map((p) => ({
    id: p.id,
    razonSocial: p.razonSocial,
    tipoProveedor: p.tipoProveedor,
    rfc: p.rfc,
    correo: p.correo,
    telefono: p.telefono,
    direccion: p.direccion,
    fuenteAlta: p.fuenteAlta,
    fechaAlta: p.fechaAlta.toISOString(),
    aduanas: p.aduanas,
    estado: p.estado,
    pdfConstanciaUrl: p.pdfConstanciaUrl,
    servicios: p.servicios
      .sort((a, b) => a.paso.orden - b.paso.orden)
      .map((s) => ({ pasoId: s.pasoId, clave: s.paso.clave, nombre: s.paso.nombre, tarifa: s.tarifaBase == null ? null : Number(s.tarifaBase) })),
    operacionesActivas: p.traficoPasos.filter((tp) => !tp.trafico.cerradaEn).length,
    serviciosEsteAnio: p.traficoPasos.filter((tp) => tp.createdAt >= inicioAnio).length,
    uso: {
      pagado: Math.round(p.traficoPasos.reduce((a, tp) => a + (tp.costo == null ? 0 : Number(tp.costo)), 0) * 100) / 100,
      operaciones: new Set(p.traficoPasos.map((tp) => tp.traficoId)).size,
    },
    ultimaAsignacion: (() => {
      const u = p.traficoPasos.filter((tp) => tp.costo != null).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
      return u ? { folio: u.trafico.referenciaAutomatica, servicio: u.paso.nombre, monto: Number(u.costo), fecha: u.updatedAt.toISOString() } : null;
    })(),
    usoPorServicio: (() => {
      const uso: Record<string, { ops: Set<string>; total: number; ultimo: Date | null }> = {};
      for (const tp of p.traficoPasos) {
        const u = (uso[tp.paso.nombre] ??= { ops: new Set(), total: 0, ultimo: null });
        u.ops.add(tp.traficoId);
        u.total += tp.costo == null ? 0 : Number(tp.costo);
        if (!u.ultimo || tp.updatedAt > u.ultimo) u.ultimo = tp.updatedAt;
      }
      return Object.fromEntries(Object.entries(uso).map(([k, u]) => [k, { operaciones: u.ops.size, total: Math.round(u.total * 100) / 100, ultimo: u.ultimo?.toISOString() ?? null }]));
    })(),
  }));
}

/** Pasos que puede hacer un proveedor externo (los servicios que se marcan al registrarlo). */
export async function dalPasosDeServicio() {
  return prisma.paso.findMany({ where: { esServicio: true, activo: true }, orderBy: { orden: 'asc' }, select: { id: true, clave: true, nombre: true } });
}

/** Para asignar proveedor en una operación: por cada paso, quién lo presta y a qué tarifa (solo activos). */
export async function dalProveedoresPorServicio(): Promise<Partial<Record<HitoOperativo, ProveedorParaPaso[]>>> {
  const servicios = await prisma.proveedorServicio.findMany({
    where: { proveedor: { estado: 'ACTIVO' } },
    include: { paso: { select: { clave: true } }, proveedor: { select: { id: true, razonSocial: true, tipoProveedor: true, aduanas: true } } },
    orderBy: { proveedor: { razonSocial: 'asc' } },
  });
  const mapa: Partial<Record<HitoOperativo, ProveedorParaPaso[]>> = {};
  for (const s of servicios) {
    (mapa[s.paso.clave] ??= []).push({
      id: s.proveedor.id,
      razonSocial: s.proveedor.razonSocial,
      tipo: s.proveedor.tipoProveedor,
      aduanas: s.proveedor.aduanas,
      tarifa: s.tarifaBase == null ? null : Number(s.tarifaBase),
    });
  }
  return mapa;
}
