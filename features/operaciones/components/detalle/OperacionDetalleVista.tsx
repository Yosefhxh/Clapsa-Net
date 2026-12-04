"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatoMoneda } from "@/shared/utils/formato";
import type { OpcionCliente, OperacionDetalle } from "../../types/vistas";
import type { ProveedorParaGasto } from "@/features/proveedores/dal/proveedores-dal";
import { TabPagosTerceros } from "./TabPagosTerceros";
import { BarraOperacion } from "./BarraOperacion";
import { TabDetalles } from "./TabDetalles";
import { TabProceso } from "./TabProceso";
import { TabCuentaGastos, calcularCuenta } from "./TabCuentaGastos";
import { TabBitacora } from "./TabBitacora";
import { BarraEtapas } from "./BarraEtapas";
import { useSession } from "@/features/session";

type Riel = { x: number; y: number; w: number; h: number; pct: number };

/** Dónde está la barra de etapas en pantalla: el riel del menú de Proceso o la columna de segmentos de las demás pestañas. */
/** El elemento visible (no la copia oculta del esqueleto de carga, que mide 0). */
function visible<T extends HTMLElement>(sel: string): T | null {
  return [...document.querySelectorAll<T>(sel)].find((x) => !x.closest('[aria-hidden="true"],[inert]') && x.getBoundingClientRect().height > 0) ?? null;
}

/** Riel en pantalla: en Proceso, el del menú de etapas; en las demás pestañas, la columna de segmentos. */
function medirRiel(): Riel | null {
  const menu = visible(".clp-pe-etapas");
  if (menu) {
    // En tableta las etapas son chips en una fila: no hay riel vertical que animar.
    if (getComputedStyle(menu).flexDirection === "row") return null;
    const q = menu.getBoundingClientRect();
    const pct = parseFloat(getComputedStyle(menu).getPropertyValue("--clp-pe-avance")) || 0;
    return { x: q.left, y: q.top + 2, w: 6, h: q.height - 4, pct };
  }
  const barra = visible(".clp-ox-etbar");
  const segs = barra ? [...barra.querySelectorAll<HTMLElement>(".clp-ox-etbar-s")] : [];
  if (!segs.length) return null;
  const a = segs[0].getBoundingClientRect(), z = segs[segs.length - 1].getBoundingClientRect();
  if (!a.height) return null;
  const ok = segs.findIndex((x) => !x.classList.contains("ok"));
  return { x: a.left + 7, y: a.top, w: 6, h: z.bottom - a.top, pct: ((ok < 0 ? segs.length : ok) / segs.length) * 100 };
}

type Tab = "proceso" | "datos" | "gastos" | "cuenta" | "bitacora";

interface Props {
  operacion: OperacionDetalle;
  opciones: OpcionCliente[];
  proveedoresGasto: ProveedorParaGasto[];
}

export function OperacionDetalleVista({ operacion: op, opciones, proveedoresGasto }: Props) {
  const [tab, setTabBase] = useState<Tab>("proceso");
  /** Riel de origen cuando el cambio de pestaña entra o sale de Proceso (para la barra que viaja). */
  const origen = useRef<Riel | null>(null);
  const setTab = (nuevo: Tab) => {
    if (nuevo === tab) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    origen.current = !quieto && (tab === "proceso" || nuevo === "proceso") ? medirRiel() : null;
    setTabBase(nuevo);
  };
  // La barra se desliza y se estira desde el riel de origen hasta el de destino, y luego aparecen los segmentos.
  useLayoutEffect(() => {
    const de = origen.current;
    origen.current = null;
    const a = de && medirRiel();
    if (!de || !a) return;
    const g = document.createElement("div");
    g.className = "clp-ox-barra-viaje";
    g.style.background = `linear-gradient(180deg, #2E9E7A 0 ${de.pct}%, #E3E8F1 ${de.pct}% 100%)`;
    document.body.append(g);
    const caja = (r: Riel) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    const viaje = g.animate([caja(de), caja(a)], { duration: 620, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "forwards" });
    const aProceso = tab === "proceso";
    const destino = visible(aProceso ? ".clp-pe-etapas" : ".clp-ox-etbar");
    const piezas = aProceso || !destino ? [] : [...destino.querySelectorAll<HTMLElement>(".clp-ox-etbar-s")];
    destino?.classList.add("clp-riel-oculto");
    piezas.forEach((x) => { x.style.opacity = "0"; });
    (aProceso ? visible(".clp-pe-nav") : destino)?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 120, easing: "ease-out", fill: "backwards" });
    viaje.onfinish = () => {
      destino?.classList.remove("clp-riel-oculto");
      piezas.forEach((x, i) => { x.style.opacity = ""; x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: i * 25, easing: "ease-out", fill: "backwards" }); });
      g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: "ease-out", fill: "forwards" }).onfinish = () => g.remove();
    };
  }, [tab]);
  const [fase, setFase] = useState(op.fase);
  const cuenta = calcularCuenta(op);
  const { puede } = useSession();

  const tabs: { id: Tab; etiqueta: string; contador?: string }[] = [
    { id: "proceso", etiqueta: "Proceso", contador: `${op.avance.completados}/${op.fases.length}` },
    { id: "datos", etiqueta: "Datos Generales" },
    { id: "gastos", etiqueta: "Pagos a Terceros", contador: String(op.gastos.length) },
    { id: "cuenta", etiqueta: "Cuenta de Gastos", contador: formatoMoneda(cuenta.total).replace(/\.00$/, "") },
    // La bitácora solo la ve quien tiene acceso a ella (Consulta no).
    ...(puede("bitacora.ver") ? [{ id: "bitacora" as Tab, etiqueta: "Bitácora" }] : []),
  ];

  // La etapa de la cápsula lleva a Proceso en la etapa actual (o a la cuenta si ya se cerró).
  const irAEtapa = () => {
    if (op.estado === "CERRADA") return setTab("cuenta");
    setFase(op.fase);
    setTab("proceso");
  };

  return (
    <div className="clp-op-detalle">
      <BarraOperacion op={op} alEtapa={irAEtapa} />

      <div className="clp-op-tabs">
        <nav className="clp-tabs2" role="tablist" aria-label="Secciones de la Operación">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.etiqueta}
              {t.contador ? <span className="clp-cnt">{t.contador}</span> : null}
            </button>
          ))}
        </nav>
      </div>

      <div className={`clp-ox-cuerpo ${tab === "proceso" ? "" : "con-barra"}`}>
        {tab === "proceso" ? null : <BarraEtapas op={op} alElegir={(f) => { setFase(f); setTab("proceso"); }} />}
        <div role="tabpanel" className="clp-op-panel" key={tab}>
          {tab === "proceso" ? <TabProceso op={op} fase={fase} alElegirFase={setFase} alIrDatos={() => setTab("datos")} alIrCuenta={() => setTab("cuenta")} alIrGastos={() => setTab("gastos")} /> : null}
          {tab === "datos" ? <TabDetalles op={op} opciones={opciones} /> : null}
          {tab === "gastos" ? <TabPagosTerceros op={op} proveedores={proveedoresGasto} /> : null}
          {tab === "cuenta" ? <TabCuentaGastos op={op} alIrGastos={() => setTab("gastos")} alIrEtapa={(f) => { setFase(f); setTab("proceso"); }} /> : null}
          {tab === "bitacora" && puede("bitacora.ver") ? <TabBitacora eventos={op.eventos} /> : null}
        </div>
      </div>
    </div>
  );
}
