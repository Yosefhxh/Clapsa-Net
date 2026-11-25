"use client";

import { useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Download, Eye, FileText, Upload } from "@/shared/components/ui/iconos";
import { useSession } from "@/features/session";
import { Drawer } from "@/shared/components/ui/Drawer";
import { useAccion } from "@/shared/hooks/useAccion";
import { revisarDocumentoAction, subirDocumentoAction } from "../../actions/operaciones-actions";
import type { DocumentoExpediente, OperacionDetalle } from "../../types/vistas";
import { PillDocumento } from "../etiquetas";
import { duracionMinima, movimientoReducido } from "@/shared/utils/animacion";

/** Mosaico de un documento: zona para soltar el PDF o, si ya hay archivo, verlo y revisarlo. */
function MosaicoDocumento({ op, d, editable, alRechazar }: { op: OperacionDetalle; d: DocumentoExpediente; editable: boolean; alRechazar: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { pendiente, ejecutar } = useAccion();
  const [encima, setEncima] = useState(false);
  // El archivo que había al abrir: si cambia (se subió o se reemplazó), el mosaico aparece con suavidad.
  const [urlInicial] = useState(d.url);
  // La barra de carga dura al menos lo que tarda en llenarse (1.2 s), aunque el archivo suba antes.
  const [cargando, setCargando] = useState(false);
  const subir = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    const animar = !movimientoReducido(), resto = duracionMinima(animar ? 1250 : 0);
    if (animar) setCargando(true);
    ejecutar(() => subirDocumentoAction(op.id, d.id, fd), () => setTimeout(() => setCargando(false), resto()));
  };
  const subiendo = pendiente || cargando;
  const obligatorio = d.requisito === "OBLIGATORIO";
  const archivo = (
    <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-label={`Archivo para ${d.nombre}`} onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
  );

  if (!d.url || (cargando && urlInicial == null)) {
    return (
      <button
        type="button"
        className={`clp-de-zona ${encima ? "encima" : ""} ${subiendo ? "cargando" : ""}`}
        disabled={!editable || subiendo}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); if (editable) setEncima(true); }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); if (editable) subir(e.dataTransfer.files[0]); }}
      >
        {archivo}
        {subiendo ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}
        <b>{d.nombre}{obligatorio ? <em aria-label="obligatorio">*</em> : null}</b>
        <span className="clp-de-sub">{subiendo ? "Subiendo…" : editable ? "Subir Archivo" : "Sin archivo"}</span>
        <small>PDF · 5 MB</small>
      </button>
    );
  }

  return (
    <div key={d.url} className={`clp-de-t ${d.estado === "APROBADO" ? "ok" : d.estado === "RECHAZADO" ? "mal" : ""} ${subiendo ? "cargando" : ""} ${d.url !== urlInicial ? "aparece" : ""}`}>
      {archivo}
      <div className="clp-de-h"><b>{d.nombre}{obligatorio ? <em>*</em> : null}</b><PillDocumento estado={d.estado} /></div>
      <a href={d.url} target="_blank" rel="noreferrer" className="clp-de-arch" title={d.nombreArchivo ?? d.nombre}>
        <FileText aria-hidden /><span>{d.nombreArchivo ?? d.nombre}</span>{d.estado === "APROBADO" ? <Download aria-hidden /> : <Eye aria-hidden />}
      </a>
      {d.motivoRechazo ? <small className="clp-de-motivo">Rechazado: {d.motivoRechazo}</small> : null}
      {editable ? (
        <div className="clp-de-acc">
          {d.estado === "POR_REVISAR" ? (
            <>
              <button type="button" className="clp-btn clp-btn-primary clp-btn-sm" disabled={pendiente} onClick={() => ejecutar(() => revisarDocumentoAction(op.id, d.id, true, null))}>Aprobar</button>
              <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm !text-red-700" disabled={pendiente} onClick={alRechazar}>Rechazar</button>
            </>
          ) : (
            <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" disabled={pendiente} onClick={() => input.current?.click()}>
              {pendiente ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}{d.estado === "RECHAZADO" ? "Subir Nueva Versión" : "Reemplazar"}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Documentos que pide una etapa, en mosaicos. */
export function DocumentosEtapa({ op, docs }: { op: OperacionDetalle; docs: DocumentoExpediente[] }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const [rechazando, setRechazando] = useState<DocumentoExpediente | null>(null);
  const [motivo, setMotivo] = useState("");
  const editable = puede("documentos.revisar") && op.estado !== "CERRADA";
  if (!docs.length) return null;
  return (
    <>
      <div className={`clp-de-grid n${Math.min(docs.length, 4)}`}>
        {docs.map((d) => <MosaicoDocumento key={d.id} op={op} d={d} editable={editable} alRechazar={() => { setMotivo(""); setRechazando(d); }} />)}
      </div>
      <Drawer
        open={rechazando != null}
        onClose={() => setRechazando(null)}
        title={`Rechazar ${rechazando?.nombre ?? ""}`}
        subtitle="Quien lo subió verá el motivo y podrá subir una nueva versión."
        footer={
          <>
            <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setRechazando(null)}>Cancelar</button>
            <button
              type="button"
              className="clp-btn clp-btn-danger"
              disabled={motivo.trim().length < 3 || pendiente}
              onClick={() => ejecutar(() => revisarDocumentoAction(op.id, rechazando!.id, false, motivo), (ok) => ok && setRechazando(null))}
            >
              Rechazar Documento
            </button>
          </>
        }
      >
        <label className="clp-label" htmlFor="motivo-rechazo">Motivo del Rechazo</label>
        <textarea id="motivo-rechazo" className="clp-input" rows={4} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. La factura no trae el valor por partida" />
      </Drawer>
    </>
  );
}
