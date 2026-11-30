"use client";

import { useSyncExternalStore } from "react";

/**
 * Valores que el navegador recuerda entre visitas para que los esqueletos de carga
 * tengan la misma forma que la pantalla real (cuántas fichas había, el acomodo del panel…).
 */
const PREFIJO = "clp-recuerda:";

export function recordar(clave: string, valor: unknown) {
  try {
    const texto = JSON.stringify(valor);
    if (localStorage.getItem(PREFIJO + clave) !== texto) localStorage.setItem(PREFIJO + clave, texto);
  } catch {
    // Sin almacenamiento (modo privado o lleno): el esqueleto usa su forma por omisión.
  }
}

const sinAvisos = () => () => {};

/**
 * Lee un valor recordado. Devuelve `undefined` mientras se hidrata la página (en el servidor no hay
 * almacenamiento), para que el esqueleto no dibuje una forma y la cambie un instante después.
 */
export function useRecordado<T>(clave: string, inicial: T): T | undefined {
  const crudo = useSyncExternalStore(
    sinAvisos,
    () => {
      try { return localStorage.getItem(PREFIJO + clave); } catch { return null; }
    },
    () => undefined,
  );
  if (crudo === undefined) return undefined;
  if (crudo === null) return inicial;
  try { return JSON.parse(crudo) as T; } catch { return inicial; }
}
