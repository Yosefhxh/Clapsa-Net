"use client";

import { useRef, useState } from "react";
import { tituloPalabras } from "@/shared/utils/formato";
import type { OperacionDetalle } from "../../types/vistas";
import { faltantesPorFase, resumenFases } from "./resumenFases";

/**
 * Barra de etapas a la izquierda de Datos Generales, Cuenta de Gastos y Bitácora:
 * un segmento por etapa, de arriba hasta abajo. Al pasar el cursor dice la etapa, su estado
 * y lo que falta; al picarla lleva a esa etapa en Proceso.
 */
export function BarraEtapas({ op, alElegir }: { op: OperacionDetalle; alElegir: (fase: number) => void }) {
  const barra = useRef<HTMLElement>(null);
  const [tip, setTip] = useState<{ top: number; n: string; e: string; f: string } | null>(null);
  const cerrada = op.estado === "CERRADA";
  const faltan = faltantesPorFase(op);
  const segmentos = resumenFases(op).map((r) => {
    const actual = !cerrada && r.fase === op.fase;
    const clase = r.completa ? "ok" : r.reconocimiento ? "rec" : actual ? "act" : "";
    const estado = r.completa ? "Completada" : r.reconocimiento ? "En reconocimiento" : actual ? "Etapa actual" : "Pendiente";
    const falta = r.completa ? [] : (faltan.get(r.fase) ?? []).map((d) => d.nombre);
    return { ...r, clase, estadoTxt: estado, falta };
  });

  const mostrar = (el: HTMLElement, s: (typeof segmentos)[number]) => {
    const b = barra.current?.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (!b) return;
    setTip({ top: r.top + r.height / 2 - b.top, n: `${s.fase} · ${tituloPalabras(s.nombre)}`, e: s.estadoTxt, f: s.falta.join(", ") });
  };

  return (
    <aside ref={barra} className="clp-ox-etbar" aria-label="Avance por etapas">
      {segmentos.map((s) => (
        <button
          key={s.fase}
          type="button"
          className={`clp-ox-etbar-s ${s.clase}`}
          aria-label={`${s.fase}. ${s.nombre}: ${s.estadoTxt}${s.falta.length ? `. Falta: ${s.falta.join(", ")}` : ""}`}
          onMouseEnter={(e) => mostrar(e.currentTarget, s)}
          onFocus={(e) => mostrar(e.currentTarget, s)}
          onMouseLeave={() => setTip(null)}
          onBlur={() => setTip(null)}
          onClick={() => alElegir(s.fase)}
        />
      ))}
      <div className={`clp-ox-etbar-tip ${tip ? "on" : ""}`} style={{ top: tip?.top ?? 0 }} aria-hidden="true">
        {tip ? <><b>{tip.n}</b><span>{tip.e}</span>{tip.f ? <small>Falta: {tip.f}</small> : null}</> : null}
      </div>
    </aside>
  );
}
