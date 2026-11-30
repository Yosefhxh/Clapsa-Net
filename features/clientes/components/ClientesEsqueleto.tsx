"use client";

import type { TipoCliente } from "@prisma/client";
import { SectionTabs, CLIENTES_TABS } from "@/shared/components/layout/SectionTabs";
import { EsqueletoCatalogo } from "@/shared/components/ui/EsqueletoCatalogo";

export const TITULO_CLIENTES: Record<TipoCliente, string> = { DIRECTO: "Clientes Directos", FORWARDER: "Clientes Forwarder" };
export const claveClientes = (tipo: TipoCliente) => `clientes-${tipo.toLowerCase()}`;

/** Esqueleto de Clientes con la misma forma y cantidad de fichas que la vista real. */
export function ClientesEsqueleto({ tipo }: { tipo: TipoCliente }) {
  return (
    <EsqueletoCatalogo
      titulo={TITULO_CLIENTES[tipo]}
      primario="Registrar Cliente"
      permiso="catalogos.editar"
      antes={<SectionTabs label="Clientes" tabs={CLIENTES_TABS} />}
      placeholder="Folio, razón social, RFC o domicilio"
      filtros={["Todos", "Activos", "Inactivos"]}
      recordarComo={claveClientes(tipo)}
    />
  );
}
