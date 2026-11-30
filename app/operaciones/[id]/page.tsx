import { notFound } from "next/navigation";
import { SinPermiso, usuarioConPermiso } from "@/shared/auth/paginas";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { OperacionDetalleVista } from "@/features/operaciones/components/detalle/OperacionDetalleVista";
import { OperacionEsqueleto } from "@/features/operaciones/components/detalle/OperacionEsqueleto";
import { dalCatalogosOperacion, dalObtenerOperacion, dalOpcionesClientes } from "@/features/operaciones/dal/operaciones-dal";
import { dalProveedoresParaGasto } from "@/features/proveedores/dal/proveedores-dal";

async function Datos({ params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioConPermiso("operaciones.ver"))) return <SinPermiso />;
  const { id } = await params;

  const [operacion, opciones, catalogos, proveedoresGasto] = await Promise.all([
    dalObtenerOperacion(id),
    dalOpcionesClientes(),
    dalCatalogosOperacion(),
    dalProveedoresParaGasto(),
  ]);
  if (!operacion) notFound();

  return (
    <TrasEsqueleto esqueleto={<OperacionEsqueleto />}>
      <OperacionDetalleVista key={operacion.id} operacion={operacion} opciones={opciones} claves={catalogos.claves} proveedoresGasto={proveedoresGasto} />
    </TrasEsqueleto>
  );
}

/** El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export default function OperacionPage({ params }: { params: Promise<{ id: string }> }) {
  return <Datos params={params} />;
}
