/**
 * Logo que viaja entre el inicio de sesión y el encabezado (0.7 s, curva .65,0,.25,1).
 * Como son dos páginas distintas, el logo se clona en <body> (que no cambia al navegar)
 * y la página de destino lo hace aterrizar en su lugar.
 */
type Sentido = "entrar" | "salir";

declare global {
  interface Window { __clpViaje?: { clon: HTMLElement; sentido: Sentido } }
}

const CURVA = "cubic-bezier(.65, 0, .25, 1)";
const reducido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Clona el logo en su posición actual, por encima de todo, para que sobreviva al cambio de página. */
export function despegarLogo(origen: HTMLElement | null, sentido: Sentido) {
  if (!origen || reducido()) return;
  window.__clpViaje?.clon.remove();
  const r = origen.getBoundingClientRect();
  const clon = origen.cloneNode(true) as HTMLElement;
  Object.assign(clon.style, {
    position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: "0",
    zIndex: "300", transformOrigin: "0 0", pointerEvents: "none", willChange: "transform",
  });
  clon.classList.add("clp-lg-viajero");
  clon.setAttribute("aria-hidden", "true");
  document.body.appendChild(clon);
  origen.style.visibility = "hidden";
  window.__clpViaje = { clon, sentido };
  // Por seguridad: si la otra página nunca lo recibe, el clon no se queda en pantalla.
  setTimeout(() => {
    if (window.__clpViaje?.clon === clon) { clon.remove(); window.__clpViaje = undefined; }
  }, 8000);
}

/** Lleva el clon al logo de esta página. Devuelve true si había un viaje pendiente en ese sentido. */
export function aterrizarLogo(destino: HTMLElement | null, sentido: Sentido, retraso: number): boolean {
  const viaje = window.__clpViaje;
  if (!viaje || viaje.sentido !== sentido || !destino) return false;
  window.__clpViaje = undefined;
  const { clon } = viaje;
  const ia = clon.querySelector("img")?.getBoundingClientRect();
  const ib = destino.querySelector("img")?.getBoundingClientRect();
  if (!ia || !ib) { clon.remove(); return false; }
  const a = clon.getBoundingClientRect();
  const s = ib.height / ia.height || 1;
  const dx = ib.left - ia.left + (ia.left - a.left) * (1 - s);
  const dy = ib.top - ia.top + (ia.top - a.top) * (1 - s);
  destino.style.visibility = "hidden";
  const anim = clon.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }], { duration: 700, delay: retraso, easing: CURVA, fill: "forwards" });
  anim.onfinish = () => {
    destino.style.visibility = "";
    destino.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 120 });
    clon.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" }).onfinish = () => clon.remove();
  };
  return true;
}
