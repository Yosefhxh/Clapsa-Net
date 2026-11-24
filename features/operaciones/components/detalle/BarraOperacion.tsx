import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Avatar } from "@/shared/components/ui/Avatar";
import { tituloPalabras } from "@/shared/utils/formato";
import type { OperacionDetalle } from "../../types/vistas";
import { TipoOperacionTag } from "../etiquetas";

/** Cápsula del expediente: todo en una línea y la etapa actual como botón que lleva a Proceso. */
export function BarraOperacion({ op, alEtapa }: { op: OperacionDetalle; alEtapa: () => void }) {
  const cerrada = op.estado === "CERRADA";
  const rec = op.pasos.some((p) => p.clave === "MODULACION" && p.estado === "RECONOCIMIENTO");
  const etapa = cerrada ? "Operación cerrada" : `${tituloPalabras(op.fases[op.fase - 1])} · ${op.fase} de 8`;
  return (
    <section className="clp-card clp-op-barra clp-ob3">
      <Link href="/operaciones" className="clp-ob3-volver" title="Volver a Operaciones" aria-label="Volver a Operaciones"><ChevronLeft aria-hidden /></Link>
      <div className="clp-ob3-i clp-ob3-ref"><b className="clp-mono">{op.folio}</b><TipoOperacionTag tipo={op.tipo} /></div>
      <div className="clp-ob3-i clp-ob3-cli" title={op.cliente?.tipo === "FORWARDER" && op.importador ? `Importador: ${op.importador.razonSocial}` : op.cliente?.razonSocial ?? ""}>
        {op.cliente ? <><Avatar texto={op.cliente.razonSocial} /><span className="clp-ob3-cli-n">{op.cliente.razonSocial}</span></> : <span className="clp-ob3-tenue">Sin cliente asignado</span>}
      </div>
      <div className="clp-ob3-i clp-ob3-suave"><em>RFC</em><span className="clp-mono">{op.cliente?.rfc ?? "—"}</span></div>
      <div className="clp-ob3-i clp-ob3-suave">{op.aduana}</div>
      <div className="clp-ob3-i clp-ob3-suave"><em>Ped.</em>{op.numeroPedimento ? <span className="clp-mono">{op.numeroPedimento}</span> : <span className="clp-ob3-tenue">Por asignar</span>}</div>
      <button type="button" className={`clp-ob2-etapa ${cerrada ? "ok" : rec ? "rec" : ""}`} onClick={alEtapa} title="Ir a la etapa en Proceso"><i />{etapa}</button>
    </section>
  );
}
