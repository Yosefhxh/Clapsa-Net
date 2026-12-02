'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import prisma from '@/shared/lib/prisma';
import { requerirUsuario } from '@/shared/auth/session';
import { ejecutar, ErrorNegocio, type Resultado } from '@/shared/lib/resultado';
import { PREFERENCIA_PANEL, WIDGETS_PANEL } from './panel';

const lugar = z.enum(WIDGETS_PANEL).nullable();
const esquema = z
  .object({ s1: lugar, s2: lugar, s3: lugar, s4: lugar, s5: lugar })
  .refine((a) => { const w = Object.values(a).filter(Boolean); return new Set(w).size === w.length; }, 'Acomodo no válido.');

/** Guarda el acomodo del panel de control del usuario actual (solo afecta su propia vista). */
export async function guardarPanelAction(acomodo: z.input<typeof esquema>): Promise<Resultado> {
  return ejecutar('guardarPanel', async () => {
    const usuario = await requerirUsuario();
    const r = esquema.safeParse(acomodo);
    if (!r.success) throw new ErrorNegocio(r.error.issues[0]?.message ?? 'Revisa el acomodo.');
    await prisma.preferenciaUsuario.upsert({
      where: { usuarioId_clave: { usuarioId: usuario.id, clave: PREFERENCIA_PANEL } },
      create: { usuarioId: usuario.id, clave: PREFERENCIA_PANEL, valor: r.data },
      update: { valor: r.data },
    });
    revalidatePath('/');
    return undefined;
  });
}

/** Regresa el panel del usuario actual al acomodo original. */
export async function restablecerPanelAction(): Promise<Resultado> {
  return ejecutar('restablecerPanel', async () => {
    const usuario = await requerirUsuario();
    await prisma.preferenciaUsuario.deleteMany({ where: { usuarioId: usuario.id, clave: PREFERENCIA_PANEL } });
    revalidatePath('/');
    return undefined;
  });
}
