import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { OperacionEsqueleto } from "@/features/operaciones/components/detalle/OperacionEsqueleto";

/** Esqueleto del expediente. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><OperacionEsqueleto /></MarcaEsqueleto>;
}
