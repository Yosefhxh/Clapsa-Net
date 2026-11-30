import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { HomeEsqueleto } from "@/features/home/components/HomeEsqueleto";

/** Esqueleto del panel de control. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><HomeEsqueleto /></MarcaEsqueleto>;
}
