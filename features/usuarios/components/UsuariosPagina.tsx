import { SinPermiso, usuarioConPermiso } from "@/shared/auth/paginas";
import { obtenerMatrizPermisos } from "@/shared/auth/matriz";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { dalActividadUsuarios, dalConteoMovimientos, dalObtenerUsuarios } from "../dal/usuarios-dal";
import { UsuariosEsqueleto } from "./UsuariosEsqueleto";
import { UsuariosVista } from "./UsuariosVista";

async function Datos() {
  if (!(await usuarioConPermiso("usuarios.gestionar"))) return <SinPermiso />;
  const [usuarios, matriz, actividad, movimientos] = await Promise.all([dalObtenerUsuarios(), obtenerMatrizPermisos(), dalActividadUsuarios(5), dalConteoMovimientos()]);
  return (
    <TrasEsqueleto esqueleto={<UsuariosEsqueleto />}>
      <UsuariosVista
        ahora={new Date().toISOString()}
        matriz={matriz}
        actividad={actividad}
        movimientos={movimientos}
        usuarios={usuarios.map((u) => ({ ...u, fechaRegistro: u.fechaRegistro.toISOString(), ultimoAcceso: u.ultimoAcceso?.toISOString() ?? null }))}
      />
    </TrasEsqueleto>
  );
}

/** Página de usuarios (solo administradores). El esqueleto lo muestra `loading.tsx` de la ruta mientras llegan los datos. */
export function UsuariosPagina() {
  return <Datos />;
}
