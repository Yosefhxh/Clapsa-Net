import type { TipoUsuario } from "@prisma/client";
import prisma from "@/shared/lib/prisma";
import { usuarioConPermiso } from "@/shared/auth/paginas";
import { obtenerMatrizPermisos, ROLES_SISTEMA } from "@/shared/auth/matriz";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { PREFIJO_OPERACION } from "@/shared/utils/folios";
import { ConfiguracionEsqueleto, ConfiguracionVista } from "./ConfiguracionVista";

async function Datos() {
  await usuarioConPermiso();
  const [agencia, aduanas, claves, alertas, matriz, conteo] = await Promise.all([
    prisma.configuracionAgencia.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } }),
    prisma.aduana.findMany({ orderBy: { nombre: "asc" } }),
    prisma.clavePedimento.findMany({ orderBy: { clave: "asc" } }),
    prisma.alertaConfig.findMany({ orderBy: { nombre: "asc" } }),
    obtenerMatrizPermisos(),
    prisma.usuario.groupBy({ by: ["tipoUsuario"], _count: { _all: true } }),
  ]);
  const usuarios = (rol: TipoUsuario) => conteo.find((c) => c.tipoUsuario === rol)?._count._all ?? 0;

  return (
    <TrasEsqueleto esqueleto={<ConfiguracionEsqueleto />}>
      <ConfiguracionVista
        datos={{
          agencia: {
            razonSocial: agencia.razonSocial,
            rfc: agencia.rfc,
            agenteAduanal: agencia.agenteAduanal,
            patente: agencia.patente,
            honorariosBase: Number(agencia.honorariosBase),
            ivaHonorarios: Number(agencia.ivaHonorarios),
          },
          aduanas,
          claves,
          alertas,
          roles: Object.fromEntries(ROLES_SISTEMA.map((r) => [r, { permisos: matriz[r], usuarios: usuarios(r) }])) as Record<TipoUsuario, { permisos: typeof matriz.ADMIN; usuarios: number }>,
          prefijoFolio: `${PREFIJO_OPERACION.IMPO}-AA-##### / ${PREFIJO_OPERACION.EXPO}-AA-#####`,
        }}
      />
    </TrasEsqueleto>
  );
}

/** Configuración del despacho. El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export function ConfiguracionPagina() {
  return <Datos />;
}
