"use client";

import { useLayoutEffect, type RefObject } from "react";
import { recordar } from "@/shared/hooks/useRecordado";

/** Recuadros de las fichas que no deben quedarse cortos (si su contenido no cabe, se recorta o se encima). */
const CAJAS = [
  ".clp-mcard", ".clp-opc", ".clp-mcf-body", ".clp-mm-body", ".clp-fx-box", ".clp-fx-crece", ".clp-fx-abajo", ".clp-fx-prep-lista",
  ".clp-fx-act", ".clp-fx-prep", ".clp-fxs", ".clp-fxs-lista", ".clp-opf-etapas", ".clp-opf-sig", ".clp-opf-mov", ".clp-opc-lista", ".clp-mc-cuerpo",
].join(", ");
/** Lo más que se encoge el bloque de fichas: debajo de esto el texto ya se lee mal. */
const MINIMO = 0.7;

function recortado(raiz: HTMLElement): boolean {
  const main = raiz.closest("main");
  if (main && main.scrollHeight - main.clientHeight > 0) return true;
  // El propio bloque de fichas recorta lo que se sale por abajo (overflow oculto).
  if (raiz.scrollHeight - raiz.clientHeight > 0) return true;
  for (const el of raiz.querySelectorAll<HTMLElement>(CAJAS)) {
    // Recortado (overflow oculto) o encimado sobre lo de abajo (overflow visible): en ambos casos no cabe.
    if (el.scrollHeight - el.clientHeight >= 1) return true;
  }
  return false;
}

/** Busca el tamaño más grande (de 1 hacia abajo) con el que no se recorta nada. */
const visibleEn = (el: HTMLElement) => el.getClientRects().length > 0;

/** Busca el tamaño más grande (de 1 hacia abajo) con el que no se recorta nada. Devuelve el que quedó. */
function ajustar(raiz: HTMLElement): number {
  // Se mide sin los desplazamientos de las entradas animadas (cuentan como contenido que «no cabe»).
  raiz.classList.add("clp-midiendo");
  try { return buscar(raiz); } finally { raiz.classList.remove("clp-midiendo"); }
}

function buscar(raiz: HTMLElement): number {
  raiz.style.zoom = "";
  if (window.innerWidth < 1024 || !recortado(raiz)) return 1;
  let bien = MINIMO, mal = 1;
  for (let i = 0; i < 7; i++) {
    const medio = (bien + mal) / 2;
    raiz.style.zoom = String(medio);
    if (recortado(raiz)) mal = medio; else bien = medio;
  }
  const z = Math.floor(bien * 1000) / 1000;
  raiz.style.zoom = String(z);
  return z;
}

/** Clave con la que se recuerda el tamaño, para que el esqueleto de la siguiente visita ya salga igual. */
export const claveZoom = (recordarComo: string, n: number) => `zoom-${recordarComo}-${n}`;

/**
 * Las fichas nunca hacen scroll ni se recortan: si en la pantalla no cabe su contenido, el bloque de fichas
 * se encoge en proporción (como la maqueta, que se dibuja a 1720×1080 y se reduce para caber). Solo desde
 * laptop; en tableta y celular las fichas van en una columna y la página se desplaza normalmente.
 *
 * Se mide antes de pintar: al montar, y en cuanto el bloque se hace visible (detrás del esqueleto está oculto)
 * o cambia de tamaño, así nunca se ve primero a otro tamaño. `memoria` guarda el resultado para el esqueleto.
 */
export function useSinRecorte(ref: RefObject<HTMLElement | null>, activo: boolean, clave: unknown, memoria?: string) {
  useLayoutEffect(() => {
    const raiz = ref.current;
    if (!raiz) return;
    if (!activo) { raiz.style.zoom = ""; return; }
    let midiendo = false;
    const medir = () => {
      // Oculto (aún detrás del esqueleto): se medirá en cuanto aparezca.
      if (midiendo || !visibleEn(raiz)) return;
      midiendo = true;
      const z = ajustar(raiz);
      if (memoria) recordar(memoria, z);
      midiendo = false;
    };
    medir();
    // ResizeObserver avisa después de acomodar y antes de pintar: el cambio no llega a verse.
    const ro = new ResizeObserver(medir);
    ro.observe(raiz);
    const marco = raiz.closest("main");
    if (marco) ro.observe(marco);
    let cuadro = 0;
    const pedir = () => { cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(medir); };
    window.addEventListener("resize", pedir);
    document.fonts?.ready.then(pedir).catch(() => {});
    document.fonts?.addEventListener?.("loadingdone", pedir);
    return () => {
      cancelAnimationFrame(cuadro); ro.disconnect();
      window.removeEventListener("resize", pedir); document.fonts?.removeEventListener?.("loadingdone", pedir); raiz.style.zoom = "";
    };
  }, [ref, activo, clave, memoria]);
}
