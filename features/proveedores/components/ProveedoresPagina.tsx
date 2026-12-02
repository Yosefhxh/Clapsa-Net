import { dalConteosInicio } from "@/features/operaciones/dal/operaciones-dal";
import prisma from "@/shared/lib/prisma";
import { usuarioConPermiso } from "@/shared/auth/paginas";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { dalObtenerProveedores } from "../dal/proveedores-dal";
import { ProveedoresEsqueleto } from "./ProveedoresEsqueleto";
import { ProveedoresVista } from "./ProveedoresVista";

async function Datos() {
  await usuarioConPermiso();
  const [proveedores, aduanas, conteos] = await Promise.all([
    dalObtenerProveedores(),
    prisma.aduana.findMany({ where: { activa: true }, orderBy: { nombre: "asc" }, select: { nombre: true } }),
    dalConteosInicio(),
  ]);
  return (
    <TrasEsqueleto esqueleto={<ProveedoresEsqueleto />}>
      <ProveedoresVista proveedores={proveedores} aduanas={aduanas.map((a) => a.nombre)} operacionesAbiertas={conteos.abiertas} />
    </TrasEsqueleto>
  );
}

/** Página de proveedores. El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export function ProveedoresPagina() {
  return <Datos />;
}
