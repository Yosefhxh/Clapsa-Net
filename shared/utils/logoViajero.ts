/**
 * Logo que viaja entre el inicio de sesión y el encabezado (0.7 s, curva .65,0,.25,1).
 * Como son dos páginas distintas, el logo se clona en <body> (que no cambia al navegar)
 * y la página de destino lo hace aterrizar en su lugar.
 */
type Sentido = "entrar" | "salir";

declare global {
  interface Window { __clpViaje?: { clon: HTMLElement; sentido: Sentido }; __clpCortina?: HTMLElement; __clpAterrizando?: Sentido }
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

/**
 * Lleva el clon al logo de esta página. Cada parte (imagen, línea y «NET») viaja por separado a su posición y
 * tamaño exactos, porque el logo del login y el del encabezado no tienen las mismas proporciones; al llegar,
 * el logo real aparece en el mismo cuadro en que se quita el clon (sin desvanecidos: no parpadea ni se acomoda).
 * Devuelve true si había un viaje pendiente en ese sentido.
 */
export function aterrizarLogo(destino: HTMLElement | null, sentido: Sentido, retraso: number): boolean {
  const viaje = window.__clpViaje;
  if (!viaje || viaje.sentido !== sentido || !destino) return false;
  window.__clpViaje = undefined;
  window.__clpAterrizando = sentido;
  const { clon } = viaje;
  const partesA = [...clon.children] as HTMLElement[], partesB = [...destino.children] as HTMLElement[];
  if (!partesA.length || partesA.length !== partesB.length) { clon.remove(); return false; }
  destino.style.visibility = "hidden";
  const anims = partesA.map((pa, i) => {
    const a = pa.getBoundingClientRect(), b = partesB[i].getBoundingClientRect();
    const sy = a.height ? b.height / a.height : 1;
    // La línea divisoria solo cambia de alto; la imagen y el texto conservan su proporción.
    const sx = pa.tagName === "SPAN" && a.width <= 2 ? 1 : sy;
    pa.style.transformOrigin = "0 0";
    pa.style.willChange = "transform";
    return pa.animate([{ transform: "none" }, { transform: `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${sx}, ${sy})` }], { duration: 700, delay: retraso, easing: CURVA, fill: "forwards" });
  });
  const llegar = () => { destino.style.visibility = ""; clon.remove(); if (window.__clpAterrizando === sentido) window.__clpAterrizando = undefined; };
  Promise.all(anims.map((x) => x.finished)).then(llegar, llegar);
  return true;
}

/** ¿Hay un logo aterrizando en ese sentido? (En desarrollo React repite los efectos: el segundo no debe cerrar la cortina.) */
export const aterrizando = (sentido: Sentido) => window.__clpAterrizando === sentido;

/*
 * Cortina azul entre el login y el sistema: cubre la pantalla con el mismo fondo del login mientras el logo
 * vuela y la otra página se carga detrás; al aterrizar el logo se desvanece y deja ver la página nueva.
 */
export function abrirCortina(duracion = 120) {
  if (reducido() || typeof document === "undefined") return;
  window.__clpCortina?.remove();
  const c = document.createElement("div");
  c.className = "clp-cortina-entrada";
  c.setAttribute("aria-hidden", "true");
  document.body.appendChild(c);
  // Al entrar cubre el login (que también es azul) casi de inmediato; al salir cubre el sistema con un desvanecido.
  c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duracion, easing: "ease-out", fill: "forwards" });
  window.__clpCortina = c;
  // Por seguridad: si el sistema tarda o falla, la cortina no se queda puesta.
  setTimeout(() => { if (window.__clpCortina === c) cerrarCortina(0); }, 6000);
}

/** Desvanece la cortina azul (si la hay). Devuelve true si había una abierta. */
export function cerrarCortina(retraso: number): boolean {
  const c = window.__clpCortina;
  if (!c) return false;
  window.__clpCortina = undefined;
  c.getAnimations().forEach((a) => a.commitStyles?.());
  c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, delay: retraso, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }).onfinish = () => c.remove();
  return true;
}
