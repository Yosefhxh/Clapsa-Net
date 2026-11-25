import { INFO_FASES } from "../../domain/fases-info";
import type { DocumentoExpediente, OperacionDetalle, PasoOperacion } from "../../types/vistas";

export interface ResumenFase {
  fase: number;
  nombre: string;
  pasos: PasoOperacion[];
  aplican: PasoOperacion[];
  hechos: number;
  total: number;
  completa: boolean;
  bloqueada: boolean;
  reconocimiento: boolean;
  estado: "Completada" | "En Proceso" | "Bloqueada" | "Pendiente";
}

/** Primera etapa que pide cada tipo de documento. */
export const faseDeDocumento = (op: OperacionDetalle, tipo: string) =>
  (INFO_FASES[op.tipo].findIndex((f) => (f.docs as string[]).includes(tipo)) + 1) || 1;

/** Estado de cada una de las 8 etapas (lo usan el menú de Proceso y la barra de las demás pestañas). */
export function resumenFases(op: OperacionDetalle): ResumenFase[] {
  const cerrada = op.estado === "CERRADA";
  const faseUnoClienteOk = !!op.cliente && !!op.importador;
  return op.fases.map((nombre, i) => {
    const fase = i + 1;
    const pasos = op.pasos.filter((p) => p.fase === fase);
    const aplican = pasos.filter((p) => p.estado !== "NO_APLICA");
    const hechos = (fase === 1 ? Number(faseUnoClienteOk) + Number(op.documentosObligatoriosAprobados) : 0) + aplican.filter((p) => p.estado === "COMPLETADO").length;
    const total = (fase === 1 ? 2 : 0) + aplican.length;
    const completa = cerrada || hechos === total;
    const bloqueada = !completa && fase > op.fase && aplican.some((p) => p.estado === "PENDIENTE" && p.bloqueo);
    const reconocimiento = !completa && aplican.some((p) => p.estado === "RECONOCIMIENTO");
    const estado = completa ? "Completada" : fase === op.fase ? "En Proceso" : bloqueada ? "Bloqueada" : "Pendiente";
    return { fase, nombre, pasos, aplican, hechos, total, completa, bloqueada, reconocimiento, estado };
  });
}

/** Documentos obligatorios que faltan, por etapa. */
export function faltantesPorFase(op: OperacionDetalle): Map<number, DocumentoExpediente[]> {
  const mapa = new Map<number, DocumentoExpediente[]>();
  for (const d of op.documentos) {
    if (d.requisito !== "OBLIGATORIO" || d.estado === "APROBADO") continue;
    const f = faseDeDocumento(op, d.tipo);
    mapa.set(f, [...(mapa.get(f) ?? []), d]);
  }
  return mapa;
}
