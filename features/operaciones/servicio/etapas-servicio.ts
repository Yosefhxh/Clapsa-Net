import 'server-only';

import { Prisma, Semaforo, TipoEvento } from '@prisma/client';
import prisma from '@/shared/lib/prisma';
import { usuarioPuede } from '@/shared/auth/permisos';
import type { UsuarioSesion } from '@/shared/auth/session-types';
import { ErrorAutorizacion } from '@/shared/auth/session';
import { ErrorNegocio } from '@/shared/lib/resultado';
import { guardarArchivo, TAMANO_MAXIMO_BYTES } from '@/shared/lib/almacenamiento';
import { normalizarPedimento } from '@/shared/utils/validaciones';
import { procesoDe } from '../dal/operaciones-dal';
import { ETAPAS, bloqueoOrden, fechaCorta, nombreDocumento, permisoEtapa, requisitos, type CategoriaDoc, type EstadoEtapa } from '../domain/etapas';

type Tx = Prisma.TransactionClient;

function exigir(usuario: UsuarioSesion, permiso: 'operaciones.operar' | 'documentos.revisar' | 'documentos.aprobar' = 'operaciones.operar') {
  if (!usuarioPuede(usuario, permiso)) throw new ErrorAutorizacion();
}

/** Movimiento de la bitácora; `campo` dice qué valor cambió cuando hay antes y después. */
async function evento(tx: Tx, traficoId: string, usuarioId: number, tipo: TipoEvento, descripcion: string, antes?: string | null, despues?: string | null, campo?: string) {
  await tx.eventoOperacion.create({ data: { traficoId, usuarioId, tipo, descripcion, campo: campo ?? null, valorAnterior: antes ?? null, valorNuevo: despues ?? null } });
}

const incluir = { cliente: { select: { tipo: true } }, archivos: { select: { etapa: true, categoria: true, revision: true } }, cargos: { select: { monto: true } } } satisfies Prisma.TraficoInclude;

/** Bloquea la operación hasta terminar la transacción: dos usuarios a la vez se atienden en orden y nadie pisa lo del otro. */
async function bloquear(tx: Tx, traficoId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Trafico" WHERE "id" = ${traficoId} FOR UPDATE`;
}

async function cargar(tx: Tx, traficoId: string) {
  await bloquear(tx, traficoId);
  const t = await tx.trafico.findUnique({ where: { id: traficoId }, include: incluir });
  if (!t) throw new ErrorNegocio('La operación ya no existe.');
  if (t.cerradaEn) throw new ErrorNegocio('La operación está cerrada.');
  if (t.inactivaEn) throw new ErrorNegocio('La operación está inactiva. Reactívala para modificarla.');
  return t;
}

/** El permiso propio de la etapa (pedimento o cuenta de gastos), si lo pide; se revisa antes de cambiar nada. */
function exigirEtapa(usuario: UsuarioSesion, tipo: 'IMPO' | 'EXPO', k: string) {
  const p = permisoEtapa(tipo, k);
  if (!p || usuarioPuede(usuario, p)) return;
  throw new ErrorAutorizacion(p === 'cuenta.emitir'
    ? 'No tienes permiso para emitir la cuenta de gastos y cerrar la operación.'
    : 'No tienes permiso para validar y pagar el pedimento ni para modular.');
}

function etapaDe(tipo: 'IMPO' | 'EXPO', k: string) {
  const i = ETAPAS[tipo].findIndex((e) => e.k === k);
  if (i < 0) throw new ErrorNegocio('Etapa no válida.');
  return { i, e: ETAPAS[tipo][i] };
}

/** Estado inicial de una operación nueva: la apertura en proceso desde ahora. */
export function procesoInicial(ahora = new Date()) {
  return { etapaActual: 0, etapasEstado: { apertura: 'prc' }, etapasInicio: { apertura: ahora.toISOString() } };
}

/**
 * Guarda lo capturado en una etapa (solo los campos que la etapa pide). Mantiene al día los datos de la
 * operación que se ven en otras partes: ETA, número de pedimento y semáforo.
 */
export async function guardarDatosEtapa(traficoId: string, etapa: string, valores: Record<string, string>, usuario: UsuarioSesion) {
  exigir(usuario);
  await prisma.$transaction(async (tx) => {
    const t = await cargar(tx, traficoId);
    const { e } = etapaDe(t.tipoOperacion, etapa);
    // Los campos de la etapa piden su permiso; las observaciones solo «operaciones.operar».
    if (Object.keys(valores).some((k) => e.campos.some((c) => c.k === k))) exigirEtapa(usuario, t.tipoOperacion, e.k);
    const estado = (t.etapasEstado ?? {}) as Record<string, EstadoEtapa>;
    if (estado[e.k] === 'ok') throw new ErrorNegocio('La etapa ya está completada.');
    const datos = { ...((t.etapasDatos ?? {}) as Record<string, Record<string, string>>) };
    const actual = { ...(datos[e.k] ?? {}) };
    const permitidos = new Set([...e.campos.map((c) => c.k), 'obs']);
    const montos = new Set(e.campos.filter((c) => c.t === 'monto').map((c) => c.k));
    for (const [k, v] of Object.entries(valores)) {
      if (!permitidos.has(k)) continue;
      let limpio = String(v ?? '').slice(0, 1000);
      // Importes: solo el número, con hasta 2 decimales.
      if (montos.has(k)) { const n = Number(limpio.replace(/[$,\s]/g, '')); limpio = Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100) : ''; }
      if (limpio === '') delete actual[k]; else actual[k] = limpio;
    }
    datos[e.k] = actual;

    const extra: Prisma.TraficoUpdateInput = {};
    if (e.k === 'apertura' && 'eta' in valores) extra.eta = actual.eta && /^\d{4}-\d{2}-\d{2}$/.test(actual.eta) ? new Date(`${actual.eta}T12:00:00Z`) : null;
    if ('ped' in valores && permitidos.has('ped')) extra.numeroPedimento = normalizarPedimento(actual.ped ?? '');
    let nuevoEstado = estado;
    if (e.k === 'modulacion' && 'resultado' in valores) {
      extra.semaforo = actual.resultado === 'rojo' ? Semaforo.ROJO : actual.resultado === 'verde' ? Semaforo.VERDE : null;
      // Con semáforo rojo la etapa queda «En reconocimiento» hasta liberarse.
      nuevoEstado = { ...estado, modulacion: actual.resultado === 'rojo' ? 'rec' : 'prc' };
    }
    await tx.trafico.update({ where: { id: traficoId }, data: { ...extra, etapasDatos: datos, etapasEstado: nuevoEstado } });
    // Trazabilidad: si se corrige un valor que ya estaba capturado, queda el campo con su valor anterior y el nuevo.
    const previos = ((t.etapasDatos ?? {}) as Record<string, Record<string, string>>)[e.k] ?? {};
    for (const c of e.campos) {
      const antes = previos[c.k] ?? '', despues = actual[c.k] ?? '';
      if (antes && c.k in valores && antes !== despues) await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, `${e.n}: ${c.l} modificado`, antes, despues || null, c.l);
    }
    if (e.k === 'modulacion' && 'resultado' in valores && estado.modulacion !== nuevoEstado.modulacion && nuevoEstado.modulacion === 'rec') {
      await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Semáforo rojo: mercancía en reconocimiento aduanero');
    }
  });
}

/** «Completar Etapa»: valida los requisitos, la marca completada y pasa a la siguiente (o cierra la operación). */
export async function completarEtapaProceso(traficoId: string, etapa: string, usuario: UsuarioSesion) {
  exigir(usuario);
  await prisma.$transaction(async (tx) => {
    const t = await cargar(tx, traficoId);
    const { i, e } = etapaDe(t.tipoOperacion, etapa);
    exigirEtapa(usuario, t.tipoOperacion, e.k);
    const proc = procesoDe(t);
    if (proc.estado[e.k] === 'ok') throw new ErrorNegocio('La etapa ya está completada.');
    const orden = bloqueoOrden(proc, e.k);
    if (orden) throw new ErrorNegocio(orden);
    const falta = requisitos(proc, i).filter((r) => !r.ok);
    if (falta.length) throw new ErrorNegocio(`Falta: ${falta.map((r) => r.t).join(', ')}.`);

    const ahora = new Date().toISOString();
    const estado = { ...proc.estado, [e.k]: 'ok' as EstadoEtapa };
    const fin = { ...((t.etapasFin ?? {}) as Record<string, string>), [e.k]: ahora };
    const inicio = { ...((t.etapasInicio ?? {}) as Record<string, string>) };
    const d = proc.datos[e.k] ?? {};
    const et = ETAPAS[t.tipoOperacion];

    if (e.k === 'previo') await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Previo registrado', null, `${fechaCorta(d.fechaPrevio)} · ${d.incidencias === 'Sí' ? `con incidencias: ${d.detalleInc}` : 'sin incidencias'}`);
    if (e.k === 'glosa') await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Clasificación registrada', null, `Fracción ${d.fraccion}${d.nico ? ` · NICO ${d.nico}` : ''}`);
    if (e.k === 'entrega') await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Entrega registrada', null, `${fechaCorta(d.fechaEntrega)} · ${d.lugar}`);
    if (e.k === 'salida') await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Salida del país registrada', null, `${fechaCorta(d.fechaSalida)} · ${d.embarque}`);
    if (e.k === 'modulacion') await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, d.resultado === 'rojo' ? 'Mercancía liberada tras reconocimiento' : 'Desaduanamiento libre', null, `Fecha de despacho ${fechaCorta(d.resultado === 'rojo' ? d.fechaLib : d.fechaMod)}`);

    if (e.k === 'cierre') {
      await tx.trafico.update({ where: { id: traficoId }, data: { etapasEstado: estado, etapasFin: fin, cerradaEn: new Date(ahora) } });
      await evento(tx, traficoId, usuario.id, TipoEvento.OPERACION, 'Operación cerrada');
      return;
    }
    const sigI = et.findIndex((x) => estado[x.k] !== 'ok');
    const data: Prisma.TraficoUpdateInput = { etapasEstado: estado, etapasFin: fin };
    if (sigI >= 0) {
      const sig = et[sigI];
      data.etapaActual = sigI;
      if (!estado[sig.k] || estado[sig.k] === 'pen') { estado[sig.k] = 'prc'; inicio[sig.k] = ahora; }
      data.etapasInicio = inicio;
      await evento(tx, traficoId, usuario.id, TipoEvento.ETAPA, 'Estatus actualizado', e.n, sig.n, 'Etapa');
    }
    await tx.trafico.update({ where: { id: traficoId }, data });
  });
}

/** Reabre una operación cerrada: la etapa de cierre vuelve a estar en proceso. */
export async function reabrirOperacion(traficoId: string, usuario: UsuarioSesion) {
  if (!usuarioPuede(usuario, 'pasos.reabrir')) throw new ErrorAutorizacion();
  await prisma.$transaction(async (tx) => {
    const t = await tx.trafico.findUnique({ where: { id: traficoId } });
    if (!t) throw new ErrorNegocio('La operación ya no existe.');
    if (!t.cerradaEn) throw new ErrorNegocio('La operación no está cerrada.');
    const et = ETAPAS[t.tipoOperacion];
    const estado = { ...((t.etapasEstado ?? {}) as Record<string, EstadoEtapa>), cierre: 'prc' as EstadoEtapa };
    const fin = { ...((t.etapasFin ?? {}) as Record<string, string>) };
    delete fin.cierre;
    await tx.trafico.update({ where: { id: traficoId }, data: { cerradaEn: null, etapaActual: et.length - 1, etapasEstado: estado, etapasFin: fin } });
    await evento(tx, traficoId, usuario.id, TipoEvento.OPERACION, 'Operación reabierta');
  });
}

const FORMATOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];

/** Sube un documento a una etapa (las fotos del previo solo como imagen; lo demás PDF o imagen, hasta 5 MB). */
export async function subirArchivoEtapa(traficoId: string, etapa: string, categoria: string, archivo: unknown, usuario: UsuarioSesion) {
  exigir(usuario, 'documentos.revisar');
  if (!(archivo instanceof File) || archivo.size === 0) throw new ErrorNegocio('Selecciona un archivo.');
  const t = await prisma.trafico.findUnique({ where: { id: traficoId } });
  if (!t) throw new ErrorNegocio('La operación ya no existe.');
  if (t.cerradaEn) throw new ErrorNegocio('La operación está cerrada.');
  if (t.inactivaEn) throw new ErrorNegocio('La operación está inactiva. Reactívala para modificarla.');
  const { e } = etapaDe(t.tipoOperacion, etapa);
  if (!(e.docs as string[]).includes(categoria)) throw new ErrorNegocio('Esta etapa no pide ese documento.');
  const nombre = archivo.name.toLowerCase();
  const esPdf = archivo.type === 'application/pdf' || nombre.endsWith('.pdf');
  const esImagen = FORMATOS_IMAGEN.includes(archivo.type) || /\.(jpe?g|png|webp)$/.test(nombre);
  if (categoria === 'fotos' ? !esImagen : !(esPdf || esImagen)) throw new ErrorNegocio(categoria === 'fotos' ? 'Las fotos deben ser JPG, PNG o WEBP.' : 'Solo se permiten PDF o imágenes.');
  if (archivo.size > TAMANO_MAXIMO_BYTES) throw new ErrorNegocio('El archivo pesa más de 5 MB.');
  const url = await guardarArchivo(archivo, `operaciones/${t.referenciaAutomatica}`, `${etapa}-${categoria}`);
  const doc = nombreDocumento(categoria as CategoriaDoc, e.k, t.tipoOperacion, t.medioTransporte);
  await prisma.$transaction(async (tx) => {
    await tx.archivoEtapa.create({
      data: { traficoId, etapa: e.k, categoria, nombre: archivo.name.slice(0, 200), url, tamano: archivo.size, mime: archivo.type || (esPdf ? 'application/pdf' : 'image/jpeg'), subidoPorId: usuario.id },
    });
    await evento(tx, traficoId, usuario.id, TipoEvento.DOCUMENTO, `${doc} subido`, null, archivo.name.slice(0, 200));
  });
}

/**
 * Revisión de Cumplimiento (Regla 1.4.14): aprueba o rechaza un documento que espera revisión.
 * Quien captura no aprueba: nadie revisa un documento que él mismo subió, y el rechazo lleva motivo.
 */
export async function revisarArchivoEtapa(traficoId: string, archivoId: string, decision: 'APROBADO' | 'RECHAZADO', motivo: string, usuario: UsuarioSesion) {
  exigir(usuario, 'documentos.aprobar');
  if (decision !== 'APROBADO' && decision !== 'RECHAZADO') throw new ErrorNegocio('Decisión no válida.');
  const razon = String(motivo ?? '').trim().slice(0, 300);
  if (decision === 'RECHAZADO' && razon.length < 5) throw new ErrorNegocio('Escribe el motivo del rechazo.');
  await prisma.$transaction(async (tx) => {
    await bloquear(tx, traficoId);
    const a = await tx.archivoEtapa.findFirst({ where: { id: archivoId, traficoId }, include: { trafico: true } });
    if (!a) throw new ErrorNegocio('El archivo ya no existe.');
    if (a.trafico.cerradaEn) throw new ErrorNegocio('La operación está cerrada.');
    if (a.trafico.inactivaEn) throw new ErrorNegocio('La operación está inactiva. Reactívala para modificarla.');
    if (((a.trafico.etapasEstado ?? {}) as Record<string, EstadoEtapa>)[a.etapa] === 'ok') throw new ErrorNegocio('La etapa ya está completada.');
    if (a.revision !== 'PENDIENTE') throw new ErrorNegocio('Este documento ya fue revisado.');
    if (a.subidoPorId === usuario.id) throw new ErrorNegocio('No puedes revisar un documento que tú subiste: quien captura no aprueba.');
    await tx.archivoEtapa.update({ where: { id: a.id }, data: { revision: decision, revisadoPorId: usuario.id, revisadoEn: new Date(), motivoRevision: decision === 'RECHAZADO' ? razon : null } });
    const doc = nombreDocumento(a.categoria as CategoriaDoc, a.etapa, a.trafico.tipoOperacion, a.trafico.medioTransporte);
    const aprobado = decision === 'APROBADO';
    await evento(tx, traficoId, usuario.id, TipoEvento.DOCUMENTO, aprobado ? `${doc} aprobado` : `${doc} rechazado: ${razon}`, 'Pendiente', aprobado ? 'Aprobado' : 'Rechazado', 'Revisión');
  });
}

export async function eliminarArchivoEtapa(traficoId: string, archivoId: string, usuario: UsuarioSesion) {
  exigir(usuario, 'documentos.revisar');
  await prisma.$transaction(async (tx) => {
    const a = await tx.archivoEtapa.findFirst({ where: { id: archivoId, traficoId }, include: { trafico: true } });
    if (!a) throw new ErrorNegocio('El archivo ya no existe.');
    if (a.trafico.cerradaEn) throw new ErrorNegocio('La operación está cerrada.');
    if (a.trafico.inactivaEn) throw new ErrorNegocio('La operación está inactiva. Reactívala para modificarla.');
    const estado = (a.trafico.etapasEstado ?? {}) as Record<string, EstadoEtapa>;
    if (estado[a.etapa] === 'ok') throw new ErrorNegocio('La etapa ya está completada.');
    await tx.archivoEtapa.delete({ where: { id: a.id } });
    const doc = nombreDocumento(a.categoria as CategoriaDoc, a.etapa, a.trafico.tipoOperacion, a.trafico.medioTransporte);
    await evento(tx, traficoId, usuario.id, TipoEvento.DOCUMENTO, `${doc} eliminado`, a.nombre, null);
  });
}
