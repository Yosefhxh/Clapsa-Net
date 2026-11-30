"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/features/session";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { Trash2 } from "@/shared/components/ui/iconos";
import { eliminarOperacionAction } from "../../actions/operaciones-actions";
import { ChevronLeft } from "lucide-react";
import { Avatar } from "@/shared/components/ui/Avatar";
import { tituloPalabras } from "@/shared/utils/formato";
import type { OperacionDetalle } from "../../types/vistas";
import { TipoOperacionTag } from "../etiquetas";

/** Cápsula del expediente: todo en una línea y la etapa actual como botón que lleva a Proceso. */
export function BarraOperacion({ op, alEtapa }: { op: OperacionDetalle; alEtapa: () => void }) {
  const cerrada = op.estado === "CERRADA";
  const rec = op.proceso.estado.modulacion === "rec";
  const etapa = cerrada ? "Operación cerrada" : `${tituloPalabras(op.fases[op.fase - 1])} · ${op.fase} de ${op.fases.length}`;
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
      <EliminarExpediente op={op} />
    </section>
  );
}

/** Eliminar desde el expediente: solo el administrador; regresa a Operaciones y ahí desaparece la operación. */
function EliminarExpediente({ op }: { op: OperacionDetalle }) {
  const { user } = useSession();
  const router = useRouter();
  const pedirEliminar = useEliminar();
  if (user?.tipoUsuario !== "ADMIN") return null;
  return (
    <button
      type="button"
      className="clp-opc-del clp-ob3-del"
      title="Eliminar operación"
      aria-label={`Eliminar ${op.folio}`}
      onClick={(e) => pedirEliminar({
        ancla: e.currentTarget,
        titulo: `¿Eliminar ${op.folio}?`,
        texto: "Se borran sus etapas, documentos, pagos a terceros, cuenta de gastos y bitácora. No se puede deshacer.",
        accion: () => eliminarOperacionAction(op.id),
        mensaje: `${op.folio} se eliminó correctamente.`,
        // Se regresa a la lista antes de borrar: el expediente ya no existirá y no debe volver a pintarse.
        antes: () => router.push("/operaciones"),
      })}
    ><Trash2 aria-hidden /></button>
  );
}
