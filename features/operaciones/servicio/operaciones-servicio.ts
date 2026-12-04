import 'server-only';

import { Prisma, TipoCliente, TipoEvento, type MedioTransporte, type TipoOperacion } from '@prisma/client';
import prisma from '@/shared/lib/prisma';
import { usuarioPuede, type Permiso } from '@/shared/auth/permisos';
import type { UsuarioSesion } from '@/shared/auth/session-types';
import { ErrorAutorizacion } from '@/shared/auth/session';
import { ErrorNegocio } from '@/shared/lib/resultado';
import { guardarArchivo } from '@/shared/lib/almacenamiento';
import { generarFolioOperacion } from '@/shared/utils/folios';
import { normalizarContenedor } from '@/shared/utils/validaciones';
import { procesoInicial } from './etapas-servicio';
import { esServicio, nombreServicio } from '@/features/proveedores/servicios';

type Tx = Prisma.TransactionClient;

function exigir(usuario: UsuarioSesion, permiso: Permiso) {
  if (!usuarioPuede(usuario, permiso)) throw new ErrorAutorizacion();
}

async function registrarEvento(
  tx: Tx,
  traficoId: string,
  usuarioId: number | null,
  tipo: TipoEvento,
  descripcion: string,
  antes?: string | null,
  despues?: string | null,
  /** Qué valor cambió, cuando hay antes y después. */
  campo?: string,
) {
  await tx.eventoOperacion.create({
    data: { traficoId, usuarioId, tipo, descripcion, campo: campo ?? null, valorAnterior: antes ?? null, valorNuevo: despues ?? null },
  });
}

/**
 * Valida la pareja cliente/importador:
 * - Cliente directo: el importador es el mismo cliente.
 * - Forwarder: el importador es obligatorio, debe ser un cliente directo y distinto del forwarder.
 */
async function resolverClienteImportador(
  db: Tx | typeof prisma,
  clienteId: number,
  importadorId: number | null,
  actual: { clienteId: number | null; importadorId: number | null } = { clienteId: null, importadorId: null },
) {
  const cliente = await db.cliente.findUnique({ where: { id: clienteId } });
  if (!cliente) throw new ErrorNegocio('El cliente ya no existe.');
  // Un cliente dado de baja no se puede asignar de nuevo (sí se conserva donde ya estaba).
  if (cliente.estado === 'INACTIVO' && cliente.id !== actual.clienteId) throw new ErrorNegocio(`${cliente.razonSocial} está inactivo. Reactívalo en Clientes para usarlo.`);
  if (cliente.tipo === TipoCliente.DIRECTO) return { cliente, importador: cliente };

  if (!importadorId) throw new ErrorNegocio('El cliente es forwarder: elige al importador que va en el pedimento.');
  if (importadorId === clienteId) throw new ErrorNegocio('El importador no puede ser el mismo forwarder.');
  const importador = await db.cliente.findUnique({ where: { id: importadorId } });
  if (!importador) throw new ErrorNegocio('El importador ya no existe.');
  if (importador.estado === 'INACTIVO' && importador.id !== actual.importadorId) throw new ErrorNegocio(`${importador.razonSocial} está inactivo. Reactívalo en Clientes para usarlo.`);
  if (importador.tipo !== TipoCliente.DIRECTO) throw new ErrorNegocio('El importador debe ser un cliente directo.');
  return { cliente, importador };
}

/** Datos para abrir una operación nueva (nace en la etapa de apertura). */
export interface NuevaOperacion {
  tipo: TipoOperacion;
  medio: MedioTransporte;
  aduana: string;
  clavePedimento: string | null;
  eta: Date | null;
  folioManual: string | null;
  observaciones?: string | null;
  clienteId: number | null;
  importadorId: number | null;
}

export async function crearOperacion(datos: NuevaOperacion, usuario: UsuarioSesion): Promise<string> {
  exigir(usuario, 'operaciones.operar');

  const aduana = await prisma.aduana.findFirst({ where: { nombre: datos.aduana, activa: true } });
  if (!aduana) throw new ErrorNegocio('Elige una aduana activa del catálogo.');
  if (datos.clavePedimento) {
    const clave = await prisma.clavePedimento.findFirst({ where: { clave: datos.clavePedimento, activa: true } });
    if (!clave || !(datos.tipo === 'IMPO' ? clave.aplicaImpo : clave.aplicaExpo)) {
      throw new ErrorNegocio('La clave de pedimento no está activa para este tipo de operación.');
    }
  }

  return prisma.$transaction(async (tx) => {
    const asignacion = datos.clienteId ? await resolverClienteImportador(tx, datos.clienteId, datos.importadorId) : null;
    const folio = await generarFolioOperacion(datos.tipo, tx);
    const trafico = await tx.trafico.create({
      data: {
        referenciaAutomatica: folio,
        folioManual: datos.folioManual,
        observaciones: datos.observaciones ?? null,
        tipoOperacion: datos.tipo,
        medioTransporte: datos.medio,
        aduana: aduana.nombre,
        clavePedimento: datos.clavePedimento,
        eta: datos.eta,
        clienteId: asignacion?.cliente.id ?? null,
        importadorId: asignacion?.importador.id ?? null,
        ejecutivoId: usuario.id,
        ...procesoInicial(),
        etapasDatos: datos.eta ? { apertura: { eta: datos.eta.toISOString().slice(0, 10) } } : {},
      },
    });
    await registrarEvento(tx, trafico.id, usuario.id, TipoEvento.OPERACION, `Operación creada con folio ${folio}`);
    if (asignacion) {
      await registrarEvento(tx, trafico.id, usuario.id, TipoEvento.ASIGNACION, descripcionAsignacion(asignacion), 'Sin cliente', asignacion.cliente.folio, 'Cliente');
    }
    return trafico.id;
  });
}

function descripcionAsignacion(a: { cliente: { folio: string; tipo: TipoCliente }; importador: { folio: string } }) {
  return a.cliente.tipo === TipoCliente.DIRECTO
    ? `Cliente directo asignado: ${a.cliente.folio}`
    : `Forwarder ${a.cliente.folio} asignado · importador ${a.importador.folio}`;
}

async function cargarOperacionAbierta(tx: Tx, traficoId: string) {
  const t = await tx.trafico.findUnique({ where: { id: traficoId } });
  if (!t) throw new ErrorNegocio('La operación ya no existe.');
  if (t.cerradaEn) throw new ErrorNegocio('La operación está cerrada. Reábrela en Facturación y Cierre para modificarla.');
  if (t.inactivaEn) throw new ErrorNegocio('La operación está inactiva. Reactívala para modificarla.');
  return t;
}

export async function asignarCliente(traficoId: string, clienteId: number, importadorId: number | null, usuario: UsuarioSesion) {
  exigir(usuario, 'operaciones.operar');
  await prisma.$transaction(async (tx) => {
    const t = await cargarOperacionAbierta(tx, traficoId);
    // Como la maqueta: el cliente se fija al completar la apertura.
    if (t.clienteId && ((t.etapasEstado ?? {}) as Record<string, string>).apertura === 'ok') {
      throw new ErrorNegocio('El cliente se fijó al completar la apertura: ya no se puede cambiar.');
    }
    // El pedimento ya quedó capturado al completar la glosa (importación) o la captura (exportación).
    const estado = (t.etapasEstado ?? {}) as Record<string, string>;
    const pedimentoIniciado = estado[t.tipoOperacion === 'IMPO' ? 'glosa' : 'captura'] === 'ok';
    const asignacion = await resolverClienteImportador(tx, clienteId, importadorId, { clienteId: t.clienteId, importadorId: t.importadorId });
    // El importador va en el pedimento: una vez iniciado ya no puede cambiar.
    if (pedimentoIniciado && t.importadorId && asignacion.importador.id !== t.importadorId) {
      throw new ErrorNegocio('El pedimento ya se inició: no se puede cambiar el importador.');
    }
    const anterior = t.clienteId ? (await tx.cliente.findUnique({ where: { id: t.clienteId }, select: { folio: true } }))?.folio : null;
    await tx.trafico.update({ where: { id: traficoId }, data: { clienteId: asignacion.cliente.id, importadorId: asignacion.importador.id } });
    await registrarEvento(tx, traficoId, usuario.id, TipoEvento.ASIGNACION, descripcionAsignacion(asignacion), anterior ?? 'Sin cliente', asignacion.cliente.folio, 'Cliente');
  });
}

export async function folioDeOperacion(id: string): Promise<string> {
  const t = await prisma.trafico.findUniqueOrThrow({ where: { id }, select: { referenciaAutomatica: true } });
  return t.referenciaAutomatica;
}

/** Agrega un contenedor o, con `contenedorId`, edita uno existente (número ISO 6346, tipo y precinto). */
export async function guardarContenedor(
  traficoId: string, contenedorId: string | null, datos: { numero: string; tipo: string | null; precinto: string | null }, usuario: UsuarioSesion,
) {
  exigir(usuario, 'operaciones.operar');
  const normal = normalizarContenedor(datos.numero);
  if (!normal) throw new ErrorNegocio('El número de contenedor no es válido (4 letras, 6 dígitos y dígito verificador).');
  const tipo = datos.tipo?.trim().slice(0, 20) || null, precinto = datos.precinto?.trim().slice(0, 20) || null;
  await prisma.$transaction(async (tx) => {
    await cargarOperacionAbierta(tx, traficoId);
    const repetido = await tx.contenedor.findFirst({ where: { traficoId, numeroContenedor: normal, ...(contenedorId ? { NOT: { id: contenedorId } } : {}) } });
    if (repetido) throw new ErrorNegocio(`${normal} ya está registrado en esta operación.`);
    if (contenedorId) {
      const c = await tx.contenedor.findFirst({ where: { id: contenedorId, traficoId } });
      if (!c) throw new ErrorNegocio('El contenedor ya no existe.');
      await tx.contenedor.update({ where: { id: contenedorId }, data: { numeroContenedor: normal, tipoContenedor: tipo, precinto } });
      await registrarEvento(tx, traficoId, usuario.id, TipoEvento.OPERACION, `Contenedor editado: ${normal}`, c.numeroContenedor, normal, 'Número de contenedor');
    } else {
      await tx.contenedor.create({ data: { traficoId, numeroContenedor: normal, tipoContenedor: tipo, precinto } });
      await registrarEvento(tx, traficoId, usuario.id, TipoEvento.OPERACION, `Contenedor agregado: ${normal}`);
    }
  });
}

export async function quitarContenedor(contenedorId: string, usuario: UsuarioSesion) {
  exigir(usuario, 'operaciones.operar');
  await prisma.$transaction(async (tx) => {
    const c = await tx.contenedor.findUnique({ where: { id: contenedorId } });
    if (!c) throw new ErrorNegocio('El contenedor ya no existe.');
    await cargarOperacionAbierta(tx, c.traficoId);
    await tx.contenedor.delete({ where: { id: contenedorId } });
    await registrarEvento(tx, c.traficoId, usuario.id, TipoEvento.OPERACION, `Contenedor quitado: ${c.numeroContenedor}`);
  });
}

const inicioDelDia = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));

/** Factura del proveedor: XML o PDF de hasta 5 MB. */
function validarFactura(archivo: unknown): File {
  if (!(archivo instanceof File) || archivo.size === 0) throw new ErrorNegocio('Selecciona la factura (XML o PDF).');
  const nombre = archivo.name.toLowerCase();
  if (!nombre.endsWith('.pdf') && !nombre.endsWith('.xml')) throw new ErrorNegocio('La factura debe ser XML o PDF.');
  if (archivo.size > 5 * 1024 * 1024) throw new ErrorNegocio('La factura pesa más de 5 MB.');
  return archivo;
}

export interface DatosGasto {
  proveedorId: number;
  /** Clave del servicio en la lista fija. */
  servicio: string;
  monto: number;
  /** AAAA-MM-DD */
  fecha: string;
  nota: string | null;
}

/** Revisa que el proveedor preste ese servicio en la aduana de la operación y que los datos sean válidos. */
async function validarGasto(tx: Tx, t: { id: string; aduana: string }, d: DatosGasto) {
  if (!Number.isFinite(d.monto) || d.monto <= 0) throw new ErrorNegocio('Escribe el importe del gasto.');
  const fecha = new Date(`${d.fecha}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) throw new ErrorNegocio('Elige la fecha del gasto.');
  if (fecha.getTime() > inicioDelDia(new Date()).getTime() + 864e5) throw new ErrorNegocio('La fecha del gasto no puede ser futura.');
  if (!esServicio(d.servicio)) throw new ErrorNegocio('Elige el servicio.');
  const servicio = await tx.proveedorServicio.findUnique({ where: { proveedorId_servicio: { proveedorId: d.proveedorId, servicio: d.servicio } }, include: { proveedor: true } });
  if (!servicio) throw new ErrorNegocio('Ese proveedor no tiene registrado ese servicio.');
  if (servicio.proveedor.aduanas.length && !servicio.proveedor.aduanas.includes(t.aduana)) throw new ErrorNegocio(`Ese proveedor no da servicio en ${t.aduana}.`);
  return { fecha, servicio };
}

/** Registra o edita un pago a un proveedor; la factura es opcional. */
export async function guardarGasto(traficoId: string, gastoId: string | null, d: DatosGasto, factura: File | null, quitarFactura: boolean, usuario: UsuarioSesion) {
  exigir(usuario, 'operaciones.operar');
  const archivo = factura ? validarFactura(factura) : null;
  const url = archivo ? await guardarArchivo(archivo, `operaciones/${traficoId}/facturas`, 'factura') : null;
  const nota = d.nota?.trim().slice(0, 120) || null;
  return prisma.$transaction(async (tx) => {
    const t = await cargarOperacionAbierta(tx, traficoId);
    if (!gastoId && servicioInactivo(await tx.proveedores.findUnique({ where: { id: d.proveedorId } }))) throw new ErrorNegocio('Ese proveedor está dado de baja. Reactívalo en Proveedores para usarlo.');
    const { fecha, servicio } = await validarGasto(tx, t, d);
    const factur = url ? { facturaUrl: url, facturaNombre: archivo!.name, facturaTamano: archivo!.size } : quitarFactura ? { facturaUrl: null, facturaNombre: null, facturaTamano: null } : {};
    const desc = `${servicio.proveedor.razonSocial} · ${nombreServicio(d.servicio)} · $${d.monto.toFixed(2)}`;
    if (!gastoId) {
      const g = await tx.gastoTercero.create({ data: { traficoId: t.id, proveedorId: d.proveedorId, servicio: d.servicio, monto: d.monto, fecha, nota, registradoPorId: usuario.id, ...factur } });
      await registrarEvento(tx, t.id, usuario.id, TipoEvento.COSTO, 'Gasto de proveedor agregado', null, desc);
      return { id: g.id };
    }
    const antes = await tx.gastoTercero.findFirst({ where: { id: gastoId, traficoId: t.id } });
    if (!antes) throw new ErrorNegocio('El gasto ya no existe.');
    await tx.gastoTercero.update({ where: { id: antes.id }, data: { proveedorId: d.proveedorId, servicio: d.servicio, monto: d.monto, fecha, nota, ...factur } });
    await registrarEvento(tx, t.id, usuario.id, TipoEvento.COSTO, 'Gasto de proveedor editado', `$${Number(antes.monto).toFixed(2)}`, desc, 'Monto');
    return { id: antes.id };
  });
}

const servicioInactivo = (p: { estado: string } | null) => !p || p.estado === 'INACTIVO';

export async function eliminarGasto(traficoId: string, gastoId: string, usuario: UsuarioSesion) {
  exigir(usuario, 'operaciones.operar');
  await prisma.$transaction(async (tx) => {
    const t = await cargarOperacionAbierta(tx, traficoId);
    const g = await tx.gastoTercero.findFirst({ where: { id: gastoId, traficoId: t.id }, include: { proveedor: true } });
    if (!g) throw new ErrorNegocio('El gasto ya no existe.');
    await tx.gastoTercero.delete({ where: { id: g.id } });
    await registrarEvento(tx, t.id, usuario.id, TipoEvento.COSTO, 'Gasto de proveedor eliminado', `${g.proveedor.razonSocial} · ${nombreServicio(g.servicio)} · $${Number(g.monto).toFixed(2)}`, null);
  });
}

const TIPOS_CARGO = ['CONTRIBUCION', 'HONORARIO', 'OTRO'] as const;

/** Cargos de la cuenta que no vienen de un proveedor: contribuciones, honorarios u otros. */
export async function agregarCargo(
  traficoId: string,
  datos: { tipo: (typeof TIPOS_CARGO)[number]; concepto: string; monto: number; moneda: string },
  usuario: UsuarioSesion,
) {
  exigir(usuario, 'cuenta.emitir');
  const concepto = datos.concepto.trim();
  if (!TIPOS_CARGO.includes(datos.tipo)) throw new ErrorNegocio('Tipo de cargo no válido.');
  if (concepto.length < 3) throw new ErrorNegocio('Escribe el concepto del cargo.');
  if (!Number.isFinite(datos.monto) || datos.monto <= 0) throw new ErrorNegocio('El importe debe ser mayor a cero.');
  await prisma.$transaction(async (tx) => {
    await cargarOperacionAbierta(tx, traficoId);
    await tx.cargoOperacion.create({ data: { traficoId, tipo: datos.tipo, concepto, monto: Math.round(datos.monto * 100) / 100, moneda: datos.moneda } });
    await registrarEvento(tx, traficoId, usuario.id, TipoEvento.COSTO, `Cargo agregado: ${concepto}`, null, `$${datos.monto.toFixed(2)}`);
  });
}

/** Cambia el importe de un concepto (desde la proforma de la etapa de pago). */
export async function actualizarMontoCargo(cargoId: string, monto: number, usuario: UsuarioSesion) {
  exigir(usuario, 'cuenta.emitir');
  if (!Number.isFinite(monto) || monto <= 0) throw new ErrorNegocio('El importe debe ser un número mayor a cero.');
  const nuevo = Math.round(monto * 100) / 100;
  await prisma.$transaction(async (tx) => {
    const c = await tx.cargoOperacion.findUnique({ where: { id: cargoId } });
    if (!c) throw new ErrorNegocio('El concepto ya no existe.');
    await cargarOperacionAbierta(tx, c.traficoId);
    if (Number(c.monto) === nuevo) return;
    await tx.cargoOperacion.update({ where: { id: cargoId }, data: { monto: nuevo } });
    await registrarEvento(tx, c.traficoId, usuario.id, TipoEvento.COSTO, `Importe de la proforma modificado: ${c.concepto}`, `$${Number(c.monto).toFixed(2)}`, `$${nuevo.toFixed(2)}`, 'Importe');
  });
}

export async function eliminarCargo(cargoId: string, usuario: UsuarioSesion) {
  exigir(usuario, 'cuenta.emitir');
  await prisma.$transaction(async (tx) => {
    const c = await tx.cargoOperacion.findUnique({ where: { id: cargoId } });
    if (!c) throw new ErrorNegocio('El cargo ya no existe.');
    await cargarOperacionAbierta(tx, c.traficoId);
    await tx.cargoOperacion.delete({ where: { id: cargoId } });
    await registrarEvento(tx, c.traficoId, usuario.id, TipoEvento.COSTO, `Cargo eliminado: ${c.concepto}`, `$${Number(c.monto).toFixed(2)}`, null);
  });
}


/**
 * Borra la operación: etapas, documentos, contenedores, pagos a terceros, cuenta de gastos y bitácora
 * se van con ella. Por ahora se permite en cualquier etapa (las reglas se definirán más adelante).
 */
/** Marca una operación inactiva (se oculta de la lista principal y no se puede trabajar) o la reactiva. */
export async function cambiarInactiva(id: string, inactiva: boolean, usuario: UsuarioSesion): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const t = await tx.trafico.findUnique({ where: { id }, select: { referenciaAutomatica: true, inactivaEn: true } });
    if (!t) throw new ErrorNegocio('La operación ya no existe.');
    if ((t.inactivaEn != null) === inactiva) throw new ErrorNegocio(inactiva ? 'La operación ya está inactiva.' : 'La operación ya está activa.');
    await tx.trafico.update({ where: { id }, data: { inactivaEn: inactiva ? new Date() : null } });
    await registrarEvento(tx, id, usuario.id, TipoEvento.OPERACION, inactiva ? 'Operación marcada inactiva' : 'Operación reactivada');
    return t.referenciaAutomatica;
  });
}

export async function eliminarOperacion(id: string): Promise<string> {
  const t = await prisma.trafico.findUnique({ where: { id }, select: { referenciaAutomatica: true } });
  if (!t) throw new ErrorNegocio('La operación ya no existe.');
  await prisma.trafico.delete({ where: { id } });
  return t.referenciaAutomatica;
}
