import { dalConteosInicio } from "@/features/operaciones/dal/operaciones-dal";
import type { TipoCliente } from "@prisma/client";
import { usuarioConPermiso } from "@/shared/auth/paginas";
import { TrasEsqueleto } from "@/shared/components/ui/Esqueleto";
import { dalListarClientes, dalListarForwarders, dalSiguientesFolios } from "../dal/clientes-dal";
import { ClientesEsqueleto } from "./ClientesEsqueleto";
import { ClientesVista } from "./ClientesVista";

async function Datos({ tipo }: { tipo: TipoCliente }) {
  await usuarioConPermiso();
  const [clientes, forwarders, siguientesFolios, conteos] = await Promise.all([dalListarClientes(tipo), dalListarForwarders(), dalSiguientesFolios(), dalConteosInicio()]);
  return (
    <TrasEsqueleto esqueleto={<ClientesEsqueleto tipo={tipo} />}>
      <ClientesVista tipo={tipo} clientes={clientes} forwarders={forwarders} siguientesFolios={siguientesFolios} hoy={new Date().toISOString()} operacionesAbiertas={conteos.abiertas} />
    </TrasEsqueleto>
  );
}

/**
 * Página de clientes de un tipo. El esqueleto lo muestra `loading.tsx` de la ruta (precargado con el
 * enlace del menú) mientras llegan los datos.
 */
export function ClientesPagina({ tipo }: { tipo: TipoCliente }) {
  return <Datos tipo={tipo} />;
}
