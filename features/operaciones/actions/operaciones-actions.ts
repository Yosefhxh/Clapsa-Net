'use server';

import { revalidatePath } from 'next/cache';
import { MedioTransporte, TipoOperacion } from '@prisma/client';
import { z } from 'zod';
import { requerirAdministrador, requerirUsuario } from '@/shared/auth/session';
import { ejecutar, ErrorNegocio, type Resultado } from '@/shared/lib/resultado';
import * as servicio from '../servicio/operaciones-servicio';
import * as etapas from '../servicio/etapas-servicio';

const textoOpcional = z
  .string()
  .trim()
  .max(200)
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const fechaOpcional = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) {
      ctx.addIssue({ code: 'custom', message: 'Fecha no válida.' });
      return z.NEVER;
    }
    return d;
  });

function validar<T>(esquema: z.ZodType<T>, datos: unknown): T {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new ErrorNegocio(r.error.issues[0]?.message ?? 'Revisa los datos capturados.');
  return r.data;
}

function refrescar(traficoId?: string) {
  revalidatePath('/operaciones');
  revalidatePath('/');
  if (traficoId) revalidatePath(`/operaciones/${traficoId}`);
}

const esquemaNueva = z.object({
  tipo: z.enum(TipoOperacion, { message: 'Elige el tipo de operación.' }),
  medio: z.enum(MedioTransporte, { message: 'Elige el medio de transporte.' }),
  aduana: z.string().trim().min(1, 'Elige la aduana.'),
  clavePedimento: textoOpcional,
  eta: fechaOpcional,
  folioManual: textoOpcional,
  observaciones: z.string().trim().max(1000, 'Las observaciones admiten hasta 1000 caracteres.').transform((v) => v || null).nullable().optional(),
  clienteId: z.number().int().positive().nullable(),
  importadorId: z.number().int().positive().nullable(),
});

export async function crearOperacionAction(datos: z.input<typeof esquemaNueva>): Promise<Resultado<{ id: string; folio: string }>> {
  return ejecutar('crearOperacion', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    const id = await servicio.crearOperacion(validar(esquemaNueva, datos), usuario);
    refrescar();
    return { id, folio: await servicio.folioDeOperacion(id) };
  }, 'Operación creada.');
}

export async function asignarClienteAction(traficoId: string, clienteId: number, importadorId: number | null): Promise<Resultado> {
  return ejecutar('asignarCliente', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.asignarCliente(traficoId, clienteId, importadorId, usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Asignación guardada.');
}


const esquemaContenedor = z.object({
  numero: z.string().trim().min(1, 'Escribe el número del contenedor.').max(20),
  tipo: z.string().trim().max(20).nullable(),
  precinto: z.string().trim().max(20).nullable(),
});

/** Agrega un contenedor (sin `contenedorId`) o edita uno existente. */
export async function guardarContenedorAction(traficoId: string, contenedorId: string | null, datos: z.input<typeof esquemaContenedor>): Promise<Resultado> {
  return ejecutar('guardarContenedor', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    const d = esquemaContenedor.parse(datos);
    await servicio.guardarContenedor(traficoId, contenedorId, d, usuario);
    refrescar(traficoId);
    return undefined;
  }, contenedorId ? 'Contenedor actualizado.' : 'Contenedor agregado.');
}

export async function quitarContenedorAction(traficoId: string, contenedorId: string): Promise<Resultado> {
  return ejecutar('quitarContenedor', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.quitarContenedor(contenedorId, usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Contenedor quitado.');
}


const esquemaCargo = z.object({
  tipo: z.enum(['CONTRIBUCION', 'HONORARIO', 'OTRO'], { message: 'Elige el tipo de cargo.' }),
  concepto: z.string().trim().min(3, 'Escribe el concepto del cargo.').max(120),
  monto: z.coerce.number({ message: 'El importe no es válido.' }).positive('El importe debe ser mayor a cero.'),
  moneda: z.enum(['MXN', 'USD'], { message: 'Moneda no válida.' }),
});

export async function agregarCargoAction(traficoId: string, datos: z.input<typeof esquemaCargo>): Promise<Resultado> {
  return ejecutar('agregarCargo', async () => {
    const usuario = await requerirUsuario('cuenta.emitir');
    await servicio.agregarCargo(traficoId, validar(esquemaCargo, datos), usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Cargo agregado.');
}

export async function actualizarMontoCargoAction(traficoId: string, cargoId: string, monto: number): Promise<Resultado> {
  return ejecutar('actualizarMontoCargo', async () => {
    const usuario = await requerirUsuario('cuenta.emitir');
    await servicio.actualizarMontoCargo(String(cargoId), validar(z.coerce.number({ message: 'El importe no es válido.' }), monto), usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function eliminarCargoAction(traficoId: string, cargoId: string): Promise<Resultado> {
  return ejecutar('eliminarCargo', async () => {
    const usuario = await requerirUsuario('cuenta.emitir');
    await servicio.eliminarCargo(cargoId, usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Cargo eliminado.');
}

/** Registra o edita un pago a un proveedor (pestaña «Pagos a terceros»); la factura (XML o PDF) es opcional. */
export async function guardarGastoAction(traficoId: string, gastoId: string | null, fd: FormData): Promise<Resultado<{ id: string }>> {
  return ejecutar('guardarGasto', async () => {
    const usuario = await requerirUsuario();
    const proveedorId = Number(fd.get('proveedorId'));
    const servicioClave = String(fd.get('servicio') ?? '');
    const monto = Number(String(fd.get('monto') ?? '').replace(/[$,\s]/g, ''));
    const fecha = String(fd.get('fecha') ?? '');
    if (!Number.isInteger(proveedorId) || !servicioClave) throw new ErrorNegocio('Elige el proveedor y el servicio.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorNegocio('Elige la fecha del gasto.');
    const archivo = fd.get('factura');
    const r = await servicio.guardarGasto(
      traficoId, gastoId,
      { proveedorId, servicio: servicioClave, monto, fecha, nota: String(fd.get('nota') ?? '') || null },
      archivo instanceof File && archivo.size > 0 ? archivo : null,
      fd.get('quitarFactura') === '1',
      usuario,
    );
    refrescar(traficoId);
    revalidatePath('/proveedores');
    return r;
  });
}

export async function eliminarGastoAction(traficoId: string, gastoId: string): Promise<Resultado> {
  return ejecutar('eliminarGasto', async () => {
    const usuario = await requerirUsuario();
    await servicio.eliminarGasto(traficoId, gastoId, usuario);
    refrescar(traficoId);
    revalidatePath('/proveedores');
    return undefined;
  });
}

/** Marca una operación inactiva o la reactiva. Solo el administrador. */
export async function cambiarInactivaAction(traficoId: string, inactiva: boolean): Promise<Resultado<{ folio: string }>> {
  return ejecutar('cambiarInactiva', async () => {
    const usuario = await requerirAdministrador();
    const folio = await servicio.cambiarInactiva(traficoId, inactiva, usuario);
    refrescar(traficoId);
    return { folio };
  });
}

/** Elimina una operación con todo lo suyo. Solo el administrador. */
export async function eliminarOperacionAction(traficoId: string): Promise<Resultado<{ folio: string }>> {
  return ejecutar('eliminarOperacion', async () => {
    await requerirAdministrador();
    const folio = await servicio.eliminarOperacion(traficoId);
    refrescar();
    return { folio };
  });
}

/* ---------- Proceso por etapas (como la maqueta) ---------- */

const claveEtapa = z.string().regex(/^[a-z]{3,20}$/, 'Etapa no válida.');
const claveCategoria = z.string().regex(/^[a-z]{2,20}$/, 'Documento no válido.');

export async function guardarDatosEtapaAction(traficoId: string, etapa: string, valores: Record<string, string>): Promise<Resultado> {
  return ejecutar('guardarDatosEtapa', async () => {
    const usuario = await requerirUsuario();
    const datos = validar(z.record(z.string().max(30), z.string().max(1000)), valores);
    await etapas.guardarDatosEtapa(traficoId, validar(claveEtapa, etapa), datos, usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function completarEtapaProcesoAction(traficoId: string, etapa: string): Promise<Resultado> {
  return ejecutar('completarEtapaProceso', async () => {
    const usuario = await requerirUsuario();
    await etapas.completarEtapaProceso(traficoId, validar(claveEtapa, etapa), usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function reabrirOperacionAction(traficoId: string): Promise<Resultado> {
  return ejecutar('reabrirOperacion', async () => {
    const usuario = await requerirUsuario();
    await etapas.reabrirOperacion(traficoId, usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function subirArchivoEtapaAction(traficoId: string, etapa: string, categoria: string, formData: FormData): Promise<Resultado> {
  return ejecutar('subirArchivoEtapa', async () => {
    const usuario = await requerirUsuario();
    await etapas.subirArchivoEtapa(traficoId, validar(claveEtapa, etapa), validar(claveCategoria, categoria), formData.get('archivo'), usuario);
    refrescar(traficoId);
    return undefined;
  });
}

/** Cumplimiento aprueba o rechaza (con motivo) un documento de una etapa. */
export async function revisarArchivoEtapaAction(traficoId: string, archivoId: string, decision: 'APROBADO' | 'RECHAZADO', motivo = ''): Promise<Resultado> {
  return ejecutar('revisarArchivoEtapa', async () => {
    const usuario = await requerirUsuario();
    await etapas.revisarArchivoEtapa(traficoId, String(archivoId), decision, String(motivo ?? ''), usuario);
    refrescar(traficoId);
    return undefined;
  }, decision === 'APROBADO' ? 'Documento aprobado.' : 'Documento rechazado.');
}

export async function eliminarArchivoEtapaAction(traficoId: string, archivoId: string): Promise<Resultado> {
  return ejecutar('eliminarArchivoEtapa', async () => {
    const usuario = await requerirUsuario();
    await etapas.eliminarArchivoEtapa(traficoId, String(archivoId), usuario);
    refrescar(traficoId);
    return undefined;
  });
}
