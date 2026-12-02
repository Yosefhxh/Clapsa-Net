import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { ConfiguracionEsqueleto } from "@/features/configuracion/components/ConfiguracionVista";

/** Esqueleto de Configuración. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><ConfiguracionEsqueleto /></MarcaEsqueleto>;
}
