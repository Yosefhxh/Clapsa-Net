import { notFound } from "next/navigation";
import { SinPermiso, usuarioConPermiso } from "@/shared/auth/paginas";
import { usuarioPuede } from "@/shared/auth/permisos";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { OperacionDetalleVista } from "@/features/operaciones/components/detalle/OperacionDetalleVista";
import { OperacionEsqueleto } from "@/features/operaciones/components/detalle/OperacionEsqueleto";
import { dalObtenerOperacion, dalOpcionesClientes } from "@/features/operaciones/dal/operaciones-dal";
import { dalProveedoresParaGasto } from "@/features/proveedores/dal/proveedores-dal";

async function Datos({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await usuarioConPermiso("operaciones.ver");
  if (!usuario) return <SinPermiso />;
  const { id } = await params;

  const [operacion, opciones, proveedoresGasto] = await Promise.all([
    dalObtenerOperacion(id),
    dalOpcionesClientes(),
    dalProveedoresParaGasto(),
  ]);
  if (!operacion) notFound();
  // Sin acceso a la bitácora, sus movimientos no salen del servidor.
  if (!usuarioPuede(usuario, "bitacora.ver")) operacion.eventos = [];

  return (
    <TrasEsqueleto esqueleto={<OperacionEsqueleto />}>
      <OperacionDetalleVista key={operacion.id} operacion={operacion} opciones={opciones} proveedoresGasto={proveedoresGasto} />
    </TrasEsqueleto>
  );
}

/** El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export default function OperacionPage({ params }: { params: Promise<{ id: string }> }) {
  return <Datos params={params} />;
}
