import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { ClientesEsqueleto } from "@/features/clientes/components/ClientesEsqueleto";

/** Esqueleto de Clientes Forwarder. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><ClientesEsqueleto tipo="FORWARDER" /></MarcaEsqueleto>;
}
