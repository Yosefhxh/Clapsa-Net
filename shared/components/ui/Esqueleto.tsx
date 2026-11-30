"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Un esqueleto que ya apareció se sostiene al menos este tiempo para que no parpadee. */
const MINIMO_MS = 400;
let visibleDesde: number | null = null;

/** Envuelve el esqueleto que se muestra mientras llegan los datos reales y anota cuándo apareció. */
export function MarcaEsqueleto({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    visibleDesde = performance.now();
  }, []);
  return <>{children}</>;
}

/** Lo que tarda el esqueleto en disolverse sobre el contenido real. */
const FUNDIDO_MS = 280;
/** Las fichas y widgets entran escalonados hasta ~1.5 s: hasta entonces su entrada no parte de transparente. */
const CRUCE_MS = 1600;

/**
 * Contenido que reemplaza a un esqueleto con un fundido cruzado: el contenido real queda debajo,
 * ya visible, y el esqueleto se disuelve encima. Lo que es igual en los dos (título, botones, barra)
 * no cambia; solo las barras grises se convierten en el texto real. Si el esqueleto estuvo visible
 * menos de 400 ms, lo sostiene lo que falte antes de disolverlo.
 */
export function TrasEsqueleto({ esqueleto, children }: { esqueleto: ReactNode; children: ReactNode }) {
  const esq = useRef<HTMLDivElement>(null);
  const cont = useRef<HTMLDivElement>(null);
  // Se lee una sola vez por montaje (en desarrollo React corre los efectos dos veces).
  const desdeRef = useRef<number | null | undefined>(undefined);

  useLayoutEffect(() => {
    if (desdeRef.current === undefined) {
      desdeRef.current = visibleDesde;
      visibleDesde = null;
    }
    const desde = desdeRef.current;
    const e = esq.current, c = cont.current;
    if (desde == null || !e || !c) return;
    let animacion: Animation | null = null;
    let listo = false;
    let quitarCruce: ReturnType<typeof setTimeout> | undefined;
    const terminar = () => {
      listo = true;
      animacion?.cancel();
      e.classList.add("clp-esq-oculto");
      e.removeAttribute("style");
      c.classList.remove("clp-esq-oculto");
    };
    const cruzar = () => {
      const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (quieto || !e.animate) { terminar(); return; }
      // El esqueleto sale del flujo y se encima justo donde queda el contenido real.
      e.classList.remove("clp-esq-oculto");
      Object.assign(e.style, { position: "absolute", top: "0px", left: "0px", zIndex: "5", pointerEvents: "none" });
      c.classList.remove("clp-esq-oculto");
      c.classList.add("clp-cruce");
      quitarCruce = setTimeout(() => c.classList.remove("clp-cruce"), CRUCE_MS);
      const base = e.getBoundingClientRect(), dest = c.getBoundingClientRect();
      Object.assign(e.style, { top: `${dest.top - base.top}px`, left: `${dest.left - base.left}px`, width: `${dest.width}px`, height: `${dest.height}px` });
      animacion = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FUNDIDO_MS, easing: "ease-out", fill: "forwards" });
      animacion.finished.then(() => { if (!listo) terminar(); }, () => {});
    };
    const falta = MINIMO_MS - (performance.now() - desde);
    const limpiar = () => { clearTimeout(quitarCruce); c.classList.remove("clp-cruce"); if (!listo) terminar(); };
    if (falta <= 0) { cruzar(); return limpiar; }
    e.classList.remove("clp-esq-oculto");
    c.classList.add("clp-esq-oculto");
    const t = setTimeout(cruzar, falta);
    return () => { clearTimeout(t); limpiar(); };
  }, []);

  return (
    <>
      {/* Copia del esqueleto que se sostiene y luego se disuelve: sin fundido de entrada, porque ya estaba en pantalla. */}
      <div ref={esq} className="clp-esq-oculto clp-esq-copia" aria-hidden="true">{esqueleto}</div>
      <div ref={cont}>{children}</div>
    </>
  );
}
