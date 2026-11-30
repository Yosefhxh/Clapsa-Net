"use client";

/**
 * «Nueva operación» desde otra sección (Inicio, Clientes): como en la maqueta, la pantalla actual sale
 * (se desvanece y baja) y se entra directo al registro, sin pasar por las fichas de Operaciones.
 * El aviso le dice a la pantalla de carga de Operaciones que dibuje el registro y no la lista.
 */
const VIGENCIA_MS = 10_000;
let avisoDesde = 0;

let esqueletoVisto = false;

export const hayNuevaOperacion = () => avisoDesde > 0 && performance.now() - avisoDesde < VIGENCIA_MS;
export const limpiarNuevaOperacion = () => { avisoDesde = 0; esqueletoVisto = false; };

/**
 * El esqueleto del registro avisa que ya entró a pantalla. Si los datos estaban precargados no hay
 * esqueleto y el registro real hace la entrada; si lo hubo, el registro real y la copia que sostiene
 * TrasEsqueleto aparecen ya visibles, sin volver a fundirse (eso era el parpadeo).
 */
export const marcarEsqueletoRegistro = () => { esqueletoVisto = true; };
export const esqueletoRegistroVisto = () => esqueletoVisto && hayNuevaOperacion();

const SALIDA_MS = 300;

/** Anima la salida de `raiz` (la vista actual) y navega al registro de una operación nueva. */
export function irANuevaOperacion(push: (url: string) => void, raiz: HTMLElement | null, cliente?: number | null) {
  avisoDesde = performance.now();
  const url = `/operaciones?nueva=1${cliente ? `&cliente=${cliente}` : ""}`;
  if (!raiz || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { push(url); return; }
  raiz.querySelectorAll<HTMLElement>(".clp-mcard, .clp-hm-wg").forEach((c, i) => c.style.setProperty("--i", String(i)));
  raiz.classList.add("clp-rc-saliendo");
  window.setTimeout(() => push(url), SALIDA_MS);
}
