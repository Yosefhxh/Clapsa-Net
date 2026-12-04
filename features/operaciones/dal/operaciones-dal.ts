import 'server-only';

import { Prisma, type TipoOperacion } from '@prisma/client';
import prisma from '@/shared/lib/prisma';
import { verSiguienteFolioOperacion } from '@/shared/utils/folios';
import { nombreServicio } from '@/features/proveedores/servicios';
import { estadoOperacion } from '../domain/proceso';
import type { OperacionDetalle, OperacionResumen, OpcionCliente } from '../types/vistas';
import {
  ETAPAS,
  documentosPendientes,
  documentosPorRevisar,
  docsObligatorios,
  archivosDe,
  etapasCompletadas,
  hoyIso,
  nombreEtapa,
  siguientePaso,
  totalEtapas,
  type EstadoEtapa,
  type ProcesoOp,
} from '../domain/etapas';

/** Estado del proceso por etapas de una operación, como lo usan los requisitos (pantalla y servidor). */
export function procesoDe(t: {
  tipoOperacion: TipoOperacion;
  medioTransporte: ProcesoOp['medio'];
  createdAt: Date;
  cerradaEn: Date | null;
  clienteId: number | null;
  importadorId: number | null;
  cliente: { tipo: string } | null;
  etapaActual: number;
  etapasEstado: Prisma.JsonValue;
  etapasDatos: Prisma.JsonValue;
  archivos: { etapa: string; categoria: string; revision?: ProcesoOp['archivos'][number]['revision'] }[];
  cargos?: { monto: Prisma.Decimal | number }[];
}): ProcesoOp {
  return {
    tipo: t.tipoOperacion,
    medio: t.medioTransporte,
    creada: hoyIso(t.createdAt),
    cerrada: t.cerradaEn != null,
    tieneCliente: t.clienteId != null,
    clienteForwarder: t.cliente?.tipo === 'FORWARDER',
    tieneImportador: t.importadorId != null,
    actual: Math.min(t.etapaActual, totalEtapas(t.tipoOperacion) - 1),
    estado: (t.etapasEstado ?? {}) as Record<string, EstadoEtapa>,
    datos: (t.etapasDatos ?? {}) as Record<string, Record<string, string>>,
    archivos: t.archivos.map((a) => ({ etapa: a.etapa, categoria: a.categoria, revision: a.revision })),
    proforma: Math.round((t.cargos ?? []).reduce((x, c) => x + Number(c.monto), 0) * 100) / 100,
  };
}

/** Situación corta (bandeja, Inicio y fichas) según la etapa. */
function situacionDe(p: ProcesoOp): string {
  if (p.cerrada) return 'Cerrada';
  if (!p.tieneCliente || (p.clienteForwarder && !p.tieneImportador)) return 'En espera de cliente';
  if (p.estado.modulacion === 'rec') return 'En reconocimiento';
  if (p.estado.modulacion === 'ok') return p.tipo === 'IMPO' ? 'Desaduanada' : 'Despachada';
  const pago = p.tipo === 'IMPO' ? 'pago' : 'captura';
  if ((p.tipo === 'IMPO' ? p.estado.glosa === 'ok' : true) && p.estado[pago] !== 'ok' && ETAPAS[p.tipo][p.actual].k === pago) return 'Por pagar pedimento';
  return nombreEtapa(p.tipo, p.actual);
}

/** Encargo conferido del importador del pedimento (o del cliente directo): si existe y cuándo vence. */
function encargoDe(c: { encargoConferido: boolean; fechaVigenciaEncargo: Date | null } | null) {
  return c ? { conferido: c.encargoConferido, vence: c.fechaVigenciaEncargo ? c.fechaVigenciaEncargo.toISOString() : null } : null;
}

/** Documentos obligatorios de todas las etapas: cuántos están aprobados, cuántos se piden, cuáles faltan y cuáles esperan revisión. */
function documentosDe(p: ProcesoOp) {
  const requeridos = ETAPAS[p.tipo].flatMap((e) => docsObligatorios(p, e).map((cat) => ({ cat, etapa: e.k })));
  const aprobados = requeridos.filter((r) => archivosDe(p, r.cat, r.etapa).some((a) => !a.revision || a.revision === 'APROBADO')).length;
  return { aprobados, requeridos: requeridos.length, faltantes: documentosPendientes(p).map((d) => d.n), porRevisar: documentosPorRevisar(p) };
}

const num = (d: Prisma.Decimal | null | undefined) => (d == null ? null : Number(d));
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

const incluirResumen = {
  cliente: { select: { folio: true, razonSocial: true, tipo: true, rfc: true, encargoConferido: true, fechaVigenciaEncargo: true } },
  importador: { select: { razonSocial: true, encargoConferido: true, fechaVigenciaEncargo: true } },
  gastos: { select: { monto: true, servicio: true } },
  eventos: { select: { descripcion: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
  contenedores: { select: { numeroContenedor: true } },
  cargos: { select: { tipo: true, monto: true } },
  archivos: { select: { etapa: true, categoria: true, revision: true } },
} satisfies Prisma.TraficoInclude;

type TraficoResumen = Prisma.TraficoGetPayload<{ include: typeof incluirResumen }>;

function aResumen(t: TraficoResumen, ivaHonorarios = 0.16): OperacionResumen {
  const ctx = { tieneCliente: t.clienteId != null, tieneImportador: t.importadorId != null, cerrada: t.cerradaEn != null };
  const proc = procesoDe(t);
  const hechas = etapasCompletadas(proc);
  const fines = (t.etapasFin ?? {}) as Record<string, string>;
  const servicios = t.gastos.map((g) => Number(g.monto));
  const sumaServicios = servicios.reduce((a, x) => a + x, 0);
  const honorarios = t.cargos.filter((c) => c.tipo === 'HONORARIO').reduce((a, c) => a + Number(c.monto), 0);
  const otrosCargos = t.cargos.filter((c) => c.tipo !== 'HONORARIO').reduce((a, c) => a + Number(c.monto), 0);
  const cuentaTotal = Math.round((sumaServicios + otrosCargos + honorarios * (1 + ivaHonorarios)) * 100) / 100;
  const porServicio = new Map<string, number>();
  t.gastos.forEach((g) => porServicio.set(nombreServicio(g.servicio), (porServicio.get(nombreServicio(g.servicio)) ?? 0) + Number(g.monto)));
  const ultimo = t.eventos[0];
  return {
    id: t.id,
    folio: t.referenciaAutomatica,
    folioManual: t.folioManual,
    tipo: t.tipoOperacion,
    medio: t.medioTransporte,
    aduana: t.aduana,
    eta: iso(t.eta),
    clienteNombre: t.cliente?.razonSocial ?? null,
    clienteFolio: t.cliente?.folio ?? null,
    clienteRfc: t.cliente?.rfc ?? null,
    clienteTipo: t.cliente?.tipo ?? null,
    importadorNombre: t.importador?.razonSocial ?? null,
    numeroPedimento: t.numeroPedimento,
    semaforo: t.semaforo,
    estado: estadoOperacion(ctx),
    situacion: situacionDe(proc),
    fase: proc.cerrada ? totalEtapas(proc.tipo) : proc.actual + 1,
    faseNombre: nombreEtapa(proc.tipo, proc.actual),
    totalEtapas: totalEtapas(proc.tipo),
    avance: { completados: hechas, total: totalEtapas(proc.tipo), porcentaje: Math.round((hechas / totalEtapas(proc.tipo)) * 100) },
    modulacion: proc.estado.modulacion ?? null,
    pagado: proc.estado[proc.tipo === 'IMPO' ? 'pago' : 'captura'] === 'ok',
    finFase: ETAPAS[proc.tipo].map((e) => (proc.estado[e.k] === 'ok' ? (fines[e.k] ?? null) : null)),
    proximoPaso: siguientePaso(proc),
    contenedores: t.contenedores.map((c) => c.numeroContenedor),
    creadaEn: t.createdAt.toISOString(),
    cerradaEn: iso(t.cerradaEn),
    inactiva: t.inactivaEn != null,
    pagosTerceros: { total: sumaServicios, cuantos: servicios.length, porServicio: [...porServicio].map(([nombre, monto]) => ({ nombre, monto })) },
    cuentaTotal,
    impuestos: t.cargos.filter((c) => c.tipo === 'CONTRIBUCION').reduce((a, c) => a + Number(c.monto), 0),
    documentos: documentosDe(proc),
    encargo: encargoDe(t.importador ?? t.cliente),
    ultimoMovimiento: ultimo ? { descripcion: ultimo.descripcion, fecha: ultimo.createdAt.toISOString() } : null,
  };
}

/** Conteos para los estados vacíos («Cómo empezar»): clientes, proveedores y operaciones abiertas. */
export async function dalConteosInicio() {
  const [clientes, proveedores, abiertas] = await Promise.all([
    prisma.cliente.count({ where: { estado: 'ACTIVO' } }),
    prisma.proveedores.count({ where: { estado: 'ACTIVO' } }),
    prisma.trafico.count({ where: { cerradaEn: null, inactivaEn: null } }),
  ]);
  return { clientes, proveedores, abiertas };
}

/** Todas las operaciones, más recientes primero, listas para la bandeja y el Home. */
export async function dalListarOperaciones(): Promise<OperacionResumen[]> {
  const [traficos, agencia] = await Promise.all([
    prisma.trafico.findMany({ include: incluirResumen, orderBy: { createdAt: 'desc' } }),
    prisma.configuracionAgencia.findUnique({ where: { id: 1 }, select: { ivaHonorarios: true } }),
  ]);
  const iva = agencia?.ivaHonorarios == null ? 0.16 : Number(agencia.ivaHonorarios);
  return traficos.map((t) => aResumen(t, iva));
}

const incluirDetalle = {
  cliente: true,
  importador: true,
  ejecutivo: { select: { id: true, nombre: true } },
  contenedores: { orderBy: { createdAt: 'asc' } },
  eventos: { include: { usuario: { select: { nombre: true } } }, orderBy: { createdAt: 'desc' } },
  cargos: { orderBy: { createdAt: 'asc' } },
  gastos: { include: { proveedor: { select: { id: true, razonSocial: true, rfc: true, tipoProveedor: true } } }, orderBy: { createdAt: 'asc' } },
  archivos: { include: { subidoPor: { select: { id: true, nombre: true } }, revisadoPor: { select: { nombre: true } } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.TraficoInclude;

const aCliente = (c: Prisma.ClienteGetPayload<object> | null) =>
  c
    ? {
        id: c.id,
        folio: c.folio,
        razonSocial: c.razonSocial,
        rfc: c.rfc,
        tipo: c.tipo,
        encargoConferido: c.encargoConferido,
        fechaVigenciaEncargo: iso(c.fechaVigenciaEncargo),
        padronImportadores: c.padronImportadores,
        domicilio: c.domicilio,
      }
    : null;

/** Detalle completo de una operación. Devuelve null si no existe. */
export async function dalObtenerOperacion(id: string): Promise<OperacionDetalle | null> {
  const [t, agencia] = await Promise.all([
    prisma.trafico.findUnique({ where: { id }, include: incluirDetalle }),
    prisma.configuracionAgencia.findUnique({ where: { id: 1 } }),
  ]);
  if (!t) return null;

  const [delCliente, aduanaCat] = await Promise.all([
    t.clienteId
      ? prisma.trafico.aggregate({ where: { clienteId: t.clienteId }, _count: { _all: true }, _max: { createdAt: true } })
      : Promise.resolve(null),
    prisma.aduana.findUnique({ where: { nombre: t.aduana }, select: { clave: true } }),
  ]);
  // Año + aduana + patente: lo que ya se sabe del número de pedimento antes de validarlo.
  const claveAduana = aduanaCat?.clave.replace(/\D/g, '').slice(0, 2) ?? '';
  const patenteOk = agencia?.patente && /^\d{4}$/.test(agencia.patente) ? agencia.patente : '';
  const inicioPedimento = claveAduana.length === 2 ? `${String(new Date().getFullYear()).slice(2)}${claveAduana}${patenteOk}` : null;
  const tipo = t.tipoOperacion;
  const ctx = { tieneCliente: t.clienteId != null, tieneImportador: t.importadorId != null, cerrada: t.cerradaEn != null };
  const proc = procesoDe(t);

  return {
    id: t.id,
    folio: t.referenciaAutomatica,
    folioManual: t.folioManual,
    observaciones: t.observaciones,
    tipo,
    medio: t.medioTransporte,
    aduana: t.aduana,
    eta: iso(t.eta),
    etd: iso(t.etd),
    clavePedimento: t.clavePedimento,
    numeroPedimento: t.numeroPedimento,
    inicioPedimento,
    blGuia: t.blGuia,
    naviera: t.naviera,
    puertoOrigen: t.puertoOrigen,
    incoterm: t.incoterm,
    valorFactura: num(t.valorFactura),
    monedaFactura: t.monedaFactura,
    vendedorExtranjero: t.vendedorExtranjero,
    fracciones: t.fracciones,
    semaforo: t.semaforo,
    ejecutivo: t.ejecutivo?.nombre ?? null,
    cerradaEn: iso(t.cerradaEn),
    inactiva: t.inactivaEn != null,
    creadaEn: t.createdAt.toISOString(),
    cliente: aCliente(t.cliente),
    importador: aCliente(t.importador),
    clienteResumen: delCliente ? { operaciones: delCliente._count._all, ultima: iso(delCliente._max.createdAt) } : null,
    estado: estadoOperacion(ctx),
    situacion: situacionDe(proc),
    fase: proc.cerrada ? totalEtapas(tipo) : proc.actual + 1,
    fases: ETAPAS[tipo].map((e) => e.n),
    avance: { completados: etapasCompletadas(proc), total: totalEtapas(tipo), porcentaje: Math.round((etapasCompletadas(proc) / totalEtapas(tipo)) * 100) },
    proceso: proc,
    etapasInicio: (t.etapasInicio ?? {}) as Record<string, string>,
    etapasFin: (t.etapasFin ?? {}) as Record<string, string>,
    archivos: t.archivos.map((a) => ({ id: a.id, etapa: a.etapa, categoria: a.categoria, nombre: a.nombre, url: a.url, tamano: a.tamano, mime: a.mime, subidoPor: a.subidoPor?.nombre ?? null, subidoPorId: a.subidoPor?.id ?? null, fecha: a.createdAt.toISOString(), revision: a.revision, revisadoPor: a.revisadoPor?.nombre ?? null, revisadoEn: iso(a.revisadoEn), motivo: a.motivoRevision })),
    proximoPaso: siguientePaso(proc),
    contenedores: t.contenedores.map((c) => ({ id: c.id, numero: c.numeroContenedor, tipo: c.tipoContenedor, precinto: c.precinto })),
    eventos: t.eventos.map((e) => ({
      id: e.id,
      fecha: e.createdAt.toISOString(),
      usuario: e.usuario?.nombre ?? 'Sistema',
      tipo: e.tipo,
      descripcion: e.descripcion,
      campo: e.campo,
      antes: e.valorAnterior,
      despues: e.valorNuevo,
    })),
    cargos: t.cargos.map((c) => ({ id: c.id, tipo: c.tipo, concepto: c.concepto, monto: Number(c.monto), moneda: c.moneda })),
    gastos: t.gastos.map((g) => ({
      id: g.id,
      proveedor: { id: g.proveedor.id, razonSocial: g.proveedor.razonSocial, rfc: g.proveedor.rfc, tipo: g.proveedor.tipoProveedor },
      servicio: nombreServicio(g.servicio),
      servicioClave: g.servicio,
      monto: Number(g.monto),
      fecha: g.fecha.toISOString().slice(0, 10),
      nota: g.nota,
      factura: g.facturaUrl ? { url: g.facturaUrl, nombre: g.facturaNombre ?? 'factura', tamano: g.facturaTamano ?? 0 } : null,
    })),
    agencia: {
      honorariosBase: num(agencia?.honorariosBase) ?? 0,
      ivaHonorarios: num(agencia?.ivaHonorarios) ?? 0.16,
    },
  };
}

/** Clientes para elegir en una operación, con los subclientes de cada forwarder. */
export async function dalOpcionesClientes(): Promise<OpcionCliente[]> {
  const clientes = await prisma.cliente.findMany({
    orderBy: { razonSocial: 'asc' },
    select: { id: true, folio: true, razonSocial: true, rfc: true, tipo: true, clientePadreId: true, encargoConferido: true, fechaVigenciaEncargo: true, padronImportadores: true, estado: true },
  });
  return clientes.map(({ estado, ...c }) => ({ ...c, activo: estado === 'ACTIVO', fechaVigenciaEncargo: iso(c.fechaVigenciaEncargo) }));
}

/** Catálogos para crear o editar operaciones. */
export async function dalCatalogosOperacion() {
  const [aduanas, claves, agencia, siguienteFolio] = await Promise.all([
    prisma.aduana.findMany({ where: { activa: true }, orderBy: { nombre: 'asc' } }),
    prisma.clavePedimento.findMany({ where: { activa: true }, orderBy: { clave: 'asc' } }),
    prisma.configuracionAgencia.findUnique({ where: { id: 1 }, select: { patente: true } }),
    verSiguienteFolioOperacion(),
  ]);
  return {
    aduanas: aduanas.map((a) => ({ clave: a.clave, nombre: a.nombre })),
    claves,
    patente: agencia?.patente ?? null,
    siguienteFolio,
  };
}
