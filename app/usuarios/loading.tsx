import { MarcaEsqueleto } from "@/shared/components/ui/Esqueleto";
import { UsuariosEsqueleto } from "@/features/usuarios/components/UsuariosEsqueleto";

/** Esqueleto de Usuarios. Next.js lo precarga con el enlace: al hacer clic la pantalla cambia al instante. */
export default function Cargando() {
  return <MarcaEsqueleto><UsuariosEsqueleto /></MarcaEsqueleto>;
}
