import prisma from "@/shared/lib/prisma";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { usuarioConPermiso } from "@/shared/auth/paginas";
import { HomeEsqueleto } from "@/features/home/components/HomeEsqueleto";
import { PanelControl } from "@/features/home/components/PanelControl";
import { dalActividadReciente } from "@/features/home/dal";
import { normalizarAcomodo, PREFERENCIA_PANEL } from "@/features/home/panel";
import { dalListarOperaciones } from "@/features/operaciones/dal/operaciones-dal";

/** El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export default function Home() {
  return <HomeDatos />;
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
        operaciones={operaciones.filter((o) => !o.inactiva)}
        movimientos={movimientos}
        acomodoGuardado={normalizarAcomodo(preferencia?.valor)}
        ahoraServidor={new Date().getTime()}
      />
    </TrasEsqueleto>
  );
}
