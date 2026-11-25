import { Suspense } from "react";
import prisma from "@/shared/lib/prisma";
import { MarcaEsqueleto, TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { usuarioConPermiso } from "@/shared/auth/paginas";
import { HomeEsqueleto } from "@/features/home/components/HomeEsqueleto";
import { PanelControl } from "@/features/home/components/PanelControl";
import { dalActividadReciente } from "@/features/home/dal";
import { normalizarAcomodo, PREFERENCIA_PANEL } from "@/features/home/panel";
import { dalListarOperaciones } from "@/features/operaciones/dal/operaciones-dal";

export default function Home() {
  return (
    <Suspense fallback={<MarcaEsqueleto><HomeEsqueleto /></MarcaEsqueleto>}>
      <HomeDatos />
    </Suspense>
  );
}

async function HomeDatos() {
  const usuario = (await usuarioConPermiso())!;
  const [operaciones, movimientos, preferencia] = await Promise.all([
    dalListarOperaciones(),
    dalActividadReciente(12),
    prisma.preferenciaUsuario.findUnique({ where: { usuarioId_clave: { usuarioId: usuario.id, clave: PREFERENCIA_PANEL } } }),
  ]);

  return (
    <TrasEsqueleto esqueleto={<HomeEsqueleto />}>
      <PanelControl
        operaciones={operaciones}
        movimientos={movimientos}
        acomodoGuardado={normalizarAcomodo(preferencia?.valor)}
        ahoraServidor={new Date().getTime()}
      />
    </TrasEsqueleto>
  );
}
