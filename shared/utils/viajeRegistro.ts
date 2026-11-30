"use client";

/*
 * Animaciones de entrada y salida del registro, por partes como en la maqueta:
 * - Entrada: primero la barra, luego la zona del documento y al final las tarjetas de datos, una tras otra,
 *   cada una con un fundido y una subida corta.
 * - Salida: el mismo orden al revés, como si se recogiera (tarjetas, documento y barra); luego regresa la
 *   lista y, al cancelar, la ficha de origen se ilumina.
 */

const CURVA = "cubic-bezier(.22,1,.36,1)";
/** Lo que tarda la lista en desvanecerse antes de que se abra el registro. */
export const SALIDA_LISTA_MS = 160;
const ENTRA_MS = 380;
const SALE_MS = 220;
const PASO_SALE_MS = 50;

const reducido = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Rectángulo de donde se abrió el registro, para iluminar esa ficha al cancelar. */
let ultimoClic: { rect: DOMRect; t: number } | null = null;
let origenAbierto: DOMRect | null = null;
let saliendo = false;

if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    const t = (e.target as HTMLElement | null)?.closest<HTMLElement>(".clp-mcard, .clp-opc, tr, button, [role='button'], a");
    if (t) ultimoClic = { rect: t.getBoundingClientRect(), t: performance.now() };
  }, true);
}

const visible = (r: DOMRect | null | undefined): r is DOMRect => !!r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;

function resaltar(el: Element) {
  (el as HTMLElement).animate(
    [{ boxShadow: "0 0 0 0 rgb(42 72 166 / 0)" }, { boxShadow: "0 0 0 3px rgb(42 72 166 / .3)", background: "#EEF3FC", offset: 0.3 }, { boxShadow: "0 0 0 0 rgb(42 72 166 / 0)" }],
    { duration: 1200, easing: "ease-out" },
  );
}

/** Partes del registro en orden de entrada: barra, documento y cada tarjeta de datos. */
function partes(raiz: HTMLElement) {
  return [raiz.querySelector(".clp-rcb"), raiz.querySelector(".clp-rc-izq"), ...raiz.querySelectorAll(".clp-rc-der > *")]
    .filter((x): x is HTMLElement => x instanceof HTMLElement && x.offsetParent !== null);
}

/** Entrada por partes: barra, documento y luego las tarjetas de datos. Devuelve si animó. */
export function entrarRegistro(raiz: HTMLElement): boolean {
  saliendo = false;
  const o = ultimoClic && performance.now() - ultimoClic.t < 1500 ? ultimoClic : null;
  ultimoClic = null;
  origenAbierto = o?.rect ?? null;
  if (reducido()) return false;
  // Atributo (no clase) para que React no lo borre al volver a pintar el registro.
  raiz.dataset.anim = "";
  // Barra a los 0 ms, documento a los 110 ms y tarjetas desde los 220 ms, 70 ms entre una y otra.
  partes(raiz).forEach((x, i) => {
    const retraso = i === 0 ? 0 : i === 1 ? 110 : 220 + (i - 2) * 70;
    x.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: ENTRA_MS, delay: retraso, easing: CURVA, fill: "backwards" });
  });
  return true;
}

/**
 * Salida: el registro se recoge por partes en el orden inverso a la entrada (tarjetas, documento y barra) y
 * después regresa la lista (`continuar`). Al cancelar, se ilumina la ficha de donde se abrió.
 */
export function salirRegistro(continuar: () => void, destino: "origen" | "nueva" | "ninguno") {
  if (saliendo) return;
  const raiz = document.querySelector<HTMLElement>(".clp-rc");
  const origen = origenAbierto;
  origenAbierto = null;
  if (!raiz || reducido()) { continuar(); return; }
  saliendo = true;
  const lista = partes(raiz).reverse();
  lista.forEach((x, i) => x.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(8px)" }], { duration: SALE_MS, delay: i * PASO_SALE_MS, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" }));
  const total = SALE_MS + Math.max(0, lista.length - 1) * PASO_SALE_MS;
  window.setTimeout(() => {
    saliendo = false;
    continuar();
    if (destino !== "origen" || !origen) return;
    // Cuando la lista ya regresó, se ilumina la ficha de origen.
    window.setTimeout(() => {
      const el = document.elementFromPoint(origen.left + origen.width / 2, origen.top + origen.height / 2)?.closest(".clp-mcard, .clp-opc, tr");
      if (el && visible(el.getBoundingClientRect())) resaltar(el);
    }, 260);
  }, total);
}
