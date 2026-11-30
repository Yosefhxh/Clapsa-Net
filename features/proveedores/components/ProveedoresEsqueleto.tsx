"use client";

import { EsqueletoCatalogo } from "@/shared/components/ui/EsqueletoCatalogo";

/** Esqueleto de Proveedores con la misma forma y cantidad de fichas que la vista real. */
export function ProveedoresEsqueleto() {
  return (
    <EsqueletoCatalogo
      titulo="Proveedores"
      primario="Registrar Proveedor"
      permiso="catalogos.editar"
      placeholder="Razón social, RFC, dirección o servicio"
      filtros={["Todos", "Logística", "Aduanal", "Generales", "Inactivos"]}
      recordarComo="proveedores"
    />
  );
}
