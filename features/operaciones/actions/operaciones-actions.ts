'use server';

import { revalidatePath } from 'next/cache';
import { MedioTransporte, TipoDocumento, TipoOperacion } from '@prisma/client';
import { z } from 'zod';
import { requerirUsuario } from '@/shared/auth/session';
import { ejecutar, ErrorNegocio, type Resultado } from '@/shared/lib/resultado';
import type { AccionPaso } from '../domain/proceso';
import * as servicio from '../servicio/operaciones-servicio';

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

const ACCIONES: AccionPaso[] = ['INICIAR', 'COMPLETAR', 'NO_APLICA', 'ACTIVAR', 'REABRIR', 'MODULAR_VERDE', 'MODULAR_ROJO', 'LIBERAR'];

export async function cambiarPasoAction(
  traficoId: string,
  traficoPasoId: string,
  accion: AccionPaso,
  extra: { numeroPedimento?: string } = {},
): Promise<Resultado> {
  return ejecutar('cambiarPaso', async () => {
    const usuario = await requerirUsuario();
    if (!ACCIONES.includes(accion)) throw new ErrorNegocio('Acción no válida.');
    await servicio.cambiarEstadoPaso(traficoPasoId, accion, usuario, extra);
    refrescar(traficoId);
    return undefined;
  });
}

export async function completarEtapaAction(
  traficoId: string,
  fase: number,
  extra: { numeroPedimento?: string; semaforo?: 'VERDE' | 'ROJO' } = {},
): Promise<Resultado<{ reconocimiento: boolean }>> {
  return ejecutar('completarEtapa', async () => {
    const usuario = await requerirUsuario();
    if (!Number.isInteger(fase) || fase < 1 || fase > 8) throw new ErrorNegocio('Etapa no válida.');
    if (extra.semaforo && extra.semaforo !== 'VERDE' && extra.semaforo !== 'ROJO') throw new ErrorNegocio('Semáforo no válido.');
    const r = await servicio.completarEtapa(traficoId, fase, usuario, extra);
    refrescar(traficoId);
    return r;
  });
}

export async function guardarObservacionesEtapaAction(traficoId: string, fase: number, texto: string): Promise<Resultado> {
  return ejecutar('guardarObservacionesEtapa', async () => {
    const usuario = await requerirUsuario();
    if (!Number.isInteger(fase) || fase < 1 || fase > 8) throw new ErrorNegocio('Etapa no válida.');
    await servicio.guardarObservacionesEtapa(traficoId, fase, String(texto ?? ''), usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function subirDocumentoAction(traficoId: string, documentoId: string, formData: FormData): Promise<Resultado> {
  return ejecutar('subirDocumento', async () => {
    const usuario = await requerirUsuario('documentos.revisar');
    await servicio.subirDocumento(documentoId, formData.get('file'), usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Documento subido. Queda por revisar.');
}

/** Documento inicial al abrir el expediente: se sube al tipo elegido (BL, factura, packing list…). */
export async function subirDocumentoInicialAction(traficoId: string, tipo: TipoDocumento, formData: FormData): Promise<Resultado> {
  return ejecutar('subirDocumentoInicial', async () => {
    const usuario = await requerirUsuario('documentos.revisar');
    if (!Object.values(TipoDocumento).includes(tipo)) throw new ErrorNegocio('Tipo de documento no válido.');
    const id = await servicio.documentoDeTipo(traficoId, tipo);
    await servicio.subirDocumento(id, formData.get('file'), usuario);
    refrescar(traficoId);
    return undefined;
  });
}

export async function revisarDocumentoAction(traficoId: string, documentoId: string, aprobar: boolean, motivo: string | null): Promise<Resultado> {
  return ejecutar('revisarDocumento', async () => {
    const usuario = await requerirUsuario('documentos.revisar');
    await servicio.revisarDocumento(documentoId, aprobar, motivo, usuario);
    refrescar(traficoId);
    return undefined;
  }, aprobar ? 'Documento aprobado.' : 'Documento rechazado.');
}

const esquemaDatos = z.object({
  folioManual: textoOpcional,
  eta: fechaOpcional,
  etd: fechaOpcional,
  clavePedimento: textoOpcional,
  blGuia: textoOpcional,
  naviera: textoOpcional,
  puertoOrigen: textoOpcional,
  incoterm: textoOpcional,
  valorFactura: z
    .union([z.number(), z.string()])
    .nullable()
    .optional()
    .transform((v, ctx) => {
      if (v === '' || v == null) return null;
      const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, ''));
      if (!Number.isFinite(n) || n < 0) {
        ctx.addIssue({ code: 'custom', message: 'El valor de la factura no es válido.' });
        return z.NEVER;
      }
      return Math.round(n * 100) / 100;
    }),
  monedaFactura: z.enum(['USD', 'MXN', 'EUR'], { message: 'Moneda no válida.' }),
  vendedorExtranjero: textoOpcional,
  fracciones: textoOpcional,
});

export async function actualizarDatosAction(traficoId: string, datos: z.input<typeof esquemaDatos>): Promise<Resultado> {
  return ejecutar('actualizarDatos', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.actualizarDatosDespacho(traficoId, validar(esquemaDatos, datos), usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Datos guardados.');
}

export async function agregarContenedorAction(traficoId: string, numero: string, tipo: string | null): Promise<Resultado> {
  return ejecutar('agregarContenedor', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.agregarContenedor(traficoId, numero, tipo?.trim() || null, usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Contenedor agregado.');
}

export async function quitarContenedorAction(traficoId: string, contenedorId: string): Promise<Resultado> {
  return ejecutar('quitarContenedor', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.quitarContenedor(contenedorId, usuario);
    refrescar(traficoId);
    return undefined;
  }, 'Contenedor quitado.');
}

export async function asignarProveedorAction(traficoId: string, traficoPasoId: string, proveedorId: number | null, costo: number | null): Promise<Resultado> {
  return ejecutar('asignarProveedor', async () => {
    const usuario = await requerirUsuario('operaciones.operar');
    await servicio.asignarProveedorPaso(traficoPasoId, proveedorId, costo, usuario);
    refrescar(traficoId);
    return undefined;
  }, proveedorId == null ? 'Proveedor quitado.' : 'Proveedor asignado.');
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
    const pasoId = String(fd.get('pasoId') ?? '');
    const monto = Number(String(fd.get('monto') ?? '').replace(/[$,\s]/g, ''));
    const fecha = String(fd.get('fecha') ?? '');
    if (!Number.isInteger(proveedorId) || !pasoId) throw new ErrorNegocio('Elige el proveedor y el servicio.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new ErrorNegocio('Elige la fecha del gasto.');
    const archivo = fd.get('factura');
    const r = await servicio.guardarGasto(
      traficoId, gastoId,
      { proveedorId, pasoId, monto, fecha, nota: String(fd.get('nota') ?? '') || null },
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
