'use server';

import { revalidatePath } from 'next/cache';
import { EstadoCatalogo, FuenteAltaProveedor, TipoProveedor } from '@prisma/client';
import { z } from 'zod';
import { esServicio, nombreServicio } from '../servicios';
import prisma from '@/shared/lib/prisma';
import { requerirAdministrador, requerirUsuario } from '@/shared/auth/session';
import { guardarArchivo, validarPdf } from '@/shared/lib/almacenamiento';
import { ejecutar, ErrorNegocio, type Resultado } from '@/shared/lib/resultado';
import { validarRfc } from '@/shared/utils/validaciones';

const esquemaProveedor = z.object({
  razonSocial: z.string().trim().min(2, 'La razón social es obligatoria.').max(200),
  tipoProveedor: z.enum(TipoProveedor, { message: 'Elige el tipo de proveedor.' }),
  rfc: z.string().trim().toUpperCase().refine((v) => validarRfc(v).valido, 'El RFC no es válido (12 o 13 caracteres).'),
  correo: z.string().trim().toLowerCase().email('El correo no es válido.'),
  telefono: z.string().trim().regex(/^\+?[\d\s-]{10,16}$/, 'El teléfono debe tener al menos 10 dígitos.'),
  direccion: z.string().trim().min(5, 'La dirección es obligatoria.').max(300),
  regimenFiscal: z.string().trim().max(300).optional().transform((v) => v || null),
  fuenteAlta: z.enum(FuenteAltaProveedor).default('MANUAL'),
  aduanas: z.array(z.string().trim().min(1)).max(30).default([]),
  servicios: z
    .array(z.object({ servicio: z.string().refine(esServicio, 'Uno de los servicios no existe.'), tarifa: z.number().nonnegative('La tarifa no puede ser negativa.').nullable() }))
    .max(30)
    .default([]),
});

export type DatosProveedor = z.input<typeof esquemaProveedor>;

function validar(datos: unknown) {
  const r = esquemaProveedor.safeParse(datos);
  if (!r.success) throw new ErrorNegocio(r.error.issues[0]?.message ?? 'Revisa los datos del proveedor.');
  if (r.data.tipoProveedor !== 'GENERALES' && r.data.servicios.length === 0) {
    throw new ErrorNegocio('Marca al menos un servicio. Sin servicios no se le podrá asignar a ninguna operación.');
  }
  return r.data;
}

/** Los servicios ya se validaron contra la lista fija; las aduanas deben existir en el catálogo. */
async function validarCatalogos(datos: ReturnType<typeof validar>) {
  if (new Set(datos.servicios.map((s) => s.servicio)).size !== datos.servicios.length) throw new ErrorNegocio('Un servicio está repetido.');
  const aduanas = await prisma.aduana.findMany({ where: { nombre: { in: datos.aduanas } }, select: { nombre: true } });
  if (aduanas.length !== new Set(datos.aduanas).size) throw new ErrorNegocio('Una de las aduanas ya no existe.');
}

function refrescar() {
  revalidatePath('/proveedores');
  revalidatePath('/operaciones', 'layout');
}

/** Valida la constancia (si viene) antes de tocar la base de datos. */
const constanciaDe = (archivo?: FormData | null) => {
  const f = archivo?.get('constancia');
  return f ? validarPdf(f) : null;
};

/** RFC y correo son únicos: avisa con un mensaje claro antes de que falle la base. */
async function validarUnicos(d: ReturnType<typeof validar>, id?: number) {
  const otro = await prisma.proveedores.findFirst({
    where: { OR: [{ rfc: d.rfc }, { correo: d.correo }], ...(id ? { id: { not: id } } : {}) },
    select: { rfc: true, razonSocial: true },
  });
  if (!otro) return;
  throw new ErrorNegocio(otro.rfc === d.rfc
    ? `Ya existe ${id ? 'otro ' : 'un '}proveedor con el RFC ${d.rfc}.`
    : `El correo ${d.correo} ya lo usa ${otro.razonSocial}.`);
}

/** Registra un proveedor; si se cargó la constancia de situación fiscal, se guarda para poder consultarla. */
export async function registrarProveedor(datos: DatosProveedor, archivo?: FormData | null): Promise<Resultado<{ id: number }>> {
  return ejecutar('registrarProveedor', async () => {
    await requerirUsuario('catalogos.editar');
    const d = validar(datos);
    const pdf = constanciaDe(archivo);
    await validarCatalogos(d);
    await validarUnicos(d);
    const pdfConstanciaUrl = pdf ? await guardarArchivo(pdf, `proveedores/${d.rfc}`, 'constancia-fiscal') : null;
    const p = await prisma.proveedores.create({
      data: {
        pdfConstanciaUrl,
        razonSocial: d.razonSocial,
        tipoProveedor: d.tipoProveedor,
        rfc: d.rfc,
        correo: d.correo,
        telefono: d.telefono,
        direccion: d.direccion,
        regimenFiscal: d.regimenFiscal,
        fuenteAlta: d.fuenteAlta,
        aduanas: [...new Set(d.aduanas)],
        servicios: { create: d.servicios.map((s) => ({ servicio: s.servicio, tarifaBase: s.tarifa })) },
      },
    });
    refrescar();
    return { id: p.id };
  });
}

export async function actualizarProveedor(id: number, datos: DatosProveedor, archivo?: FormData | null): Promise<Resultado> {
  return ejecutar('actualizarProveedor', async () => {
    await requerirUsuario('catalogos.editar');
    const d = validar(datos);
    const pdf = constanciaDe(archivo);
    await validarCatalogos(d);
    await validarUnicos(d, id);
    const pdfConstanciaUrl = pdf ? await guardarArchivo(pdf, `proveedores/${d.rfc}`, 'constancia-fiscal') : undefined;
    await prisma.$transaction(async (tx) => {
      // Un servicio con pagos registrados en una operación abierta no se puede quitar.
      const enUso = await tx.gastoTercero.findFirst({
        where: { proveedorId: id, trafico: { cerradaEn: null }, servicio: { notIn: d.servicios.map((s) => s.servicio) } },
        select: { servicio: true },
      });
      if (enUso) throw new ErrorNegocio(`No se puede quitar “${nombreServicio(enUso.servicio)}”: tiene pagos en operaciones abiertas.`);

      await tx.proveedores.update({
        where: { id },
        data: {
          razonSocial: d.razonSocial,
          tipoProveedor: d.tipoProveedor,
          rfc: d.rfc,
          correo: d.correo,
          telefono: d.telefono,
          direccion: d.direccion,
          regimenFiscal: d.regimenFiscal,
          aduanas: [...new Set(d.aduanas)],
          ...(pdfConstanciaUrl ? { pdfConstanciaUrl, fuenteAlta: 'CONSTANCIA' as const } : {}),
        },
      });
      await tx.proveedorServicio.deleteMany({ where: { proveedorId: id, servicio: { notIn: d.servicios.map((s) => s.servicio) } } });
      for (const s of d.servicios) {
        await tx.proveedorServicio.upsert({
          where: { proveedorId_servicio: { proveedorId: id, servicio: s.servicio } },
          update: { tarifaBase: s.tarifa },
          create: { proveedorId: id, servicio: s.servicio, tarifaBase: s.tarifa },
        });
      }
    });
    refrescar();
    return undefined;
  }, 'Proveedor actualizado.');
}

/** Dar de baja o reactivar: un proveedor inactivo ya no se ofrece al asignar pasos. */
export async function cambiarEstadoProveedores(ids: number[], estado: EstadoCatalogo): Promise<Resultado<{ cambiados: number }>> {
  return ejecutar('cambiarEstadoProveedores', async () => {
    await requerirUsuario('catalogos.eliminar');
    const lista = z.array(z.number().int().positive()).min(1, 'Elige al menos un proveedor.').max(500).safeParse(ids);
    if (!lista.success) throw new ErrorNegocio(lista.error.issues[0]?.message ?? 'Elige al menos un proveedor.');
    if (!Object.values(EstadoCatalogo).includes(estado)) throw new ErrorNegocio('Estado no válido.');
    const r = await prisma.proveedores.updateMany({ where: { id: { in: lista.data }, estado: { not: estado } }, data: { estado } });
    refrescar();
    return { cambiados: r.count };
  });
}

export async function eliminarProveedorAction(id: number): Promise<Resultado> {
  return ejecutar('eliminarProveedor', async () => {
    await requerirAdministrador();
    // Por ahora se permite aunque esté en operaciones: sus pagos a terceros se borran con él.
    await prisma.$transaction([
      prisma.gastoTercero.deleteMany({ where: { proveedorId: id } }),
      prisma.proveedores.delete({ where: { id } }),
    ]);
    refrescar();
    return undefined;
  }, 'Proveedor eliminado.');
}
