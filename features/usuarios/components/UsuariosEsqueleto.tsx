"use client";

import { EsqueletoCatalogo } from "@/shared/components/ui/EsqueletoCatalogo";
import { ROLES } from "../roles";

/** Esqueleto de Usuarios con la misma forma y cantidad de fichas que la vista real. */
export function UsuariosEsqueleto() {
  return (
    <EsqueletoCatalogo
      titulo="Gestión de Usuarios"
      primario="Nuevo Usuario"
      placeholder="Nombre o correo"
      filtros={["Todos", ...Object.values(ROLES).map((r) => r.corto), "Inactivos"]}
      recordarComo="usuarios"
      tarjeta="usuario"
    />
  );
}
