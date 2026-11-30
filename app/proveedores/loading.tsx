import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { ProveedoresEsqueleto } from "@/features/proveedores/components/ProveedoresEsqueleto";

/** Esqueleto de Proveedores. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><ProveedoresEsqueleto /></MarcaEsqueleto>;
}
