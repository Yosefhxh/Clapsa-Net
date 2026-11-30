import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { OperacionesEsqueleto } from "@/features/operaciones/components/OperacionesEsqueleto";

/**
 * Next.js precarga este esqueleto junto con el enlace del menú: al hacer clic en Operaciones
 * la pantalla cambia al instante, sin quedarse congelada esperando al servidor.
 * Va dentro del grupo (lista) para que no aparezca al abrir el expediente de una operación.
 */
export default function Cargando() {
  return <MarcaEsqueleto><OperacionesEsqueleto /></MarcaEsqueleto>;
}
