"use client";

import { useSyncExternalStore } from "react";

/**
 * Tipo de pantalla según el ancho: escritorio (≥1280 px), laptop chica (1024–1279),
 * tableta (640–1023) y celular (<640). En el servidor se asume escritorio.
 */
export type Pantalla = "escritorio" | "laptop" | "tableta" | "celular";

const CONSULTAS: [Pantalla, string][] = [
  ["celular", "(max-width: 639px)"],
  ["tableta", "(max-width: 1023px)"],
  ["laptop", "(max-width: 1279px)"],
];

function actual(): Pantalla {
  return CONSULTAS.find(([, q]) => window.matchMedia(q).matches)?.[0] ?? "escritorio";
}

function suscribir(avisar: () => void) {
  const listas = CONSULTAS.map(([, q]) => window.matchMedia(q));
  listas.forEach((m) => m.addEventListener("change", avisar));
  return () => listas.forEach((m) => m.removeEventListener("change", avisar));
}

export function usePantalla(): Pantalla {
  return useSyncExternalStore(suscribir, actual, () => "escritorio");
}

/** Registros por página de las fichas: lo de escritorio, 6 en laptop chica, 4 en tableta y 3 en celular. */
export function usePorPagina(escritorio: number): number {
  const p = usePantalla();
  return p === "escritorio" ? escritorio : p === "laptop" ? Math.min(6, escritorio) : p === "tableta" ? 4 : 3;
}
