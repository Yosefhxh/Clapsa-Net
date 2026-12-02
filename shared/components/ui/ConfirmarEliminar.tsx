"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Check } from "lucide-react";
import { Trash2 } from "@/shared/components/ui/iconos";
import type { Resultado } from "@/shared/lib/resultado";

export interface PedidoEliminar {
  /** Botón desde donde se pidió: su ficha o fila se atenúa mientras se elimina. */
  ancla: HTMLElement | null;
  titulo: string;
  texto: string;
  /** Cuando las reglas no dejan eliminar: solo se explica el motivo. */
  bloqueo?: { texto: string };
}

interface Eliminar extends PedidoEliminar {
  accion: () => Promise<Resultado<unknown>>;
  /** Mensaje al terminar, p. ej. «IMP-26-00004 se eliminó correctamente.» */
  mensaje: string;
  /** Antes de eliminar (p. ej. cerrar el detalle abierto o salir del expediente). */
  antes?: () => void;
  /** Después de eliminar con éxito. */
  despues?: () => void;
}

type Fase = "pregunta" | "eliminando" | "listo" | "error";
interface Aviso { id: number; pedido: Eliminar; fase: Fase; texto?: string }

/** Tiempo que queda visible el aviso final y duración de su salida (igual al CSS). */
const VISIBLE_MS = 3200;
const SALIDA_MS = 220;

/** Ficha, fila o barra que contiene el botón: se atenúa mientras se elimina. */
const CONTENEDOR = ".clp-mcard, .clp-opc, .clp-ox-gc, tr, .clp-ob3";

function atenuar(el: HTMLElement | null | undefined) {
  const objetivo = el?.closest<HTMLElement>(CONTENEDOR) ?? null;
  objetivo?.classList.add("clp-eliminando");
  return () => objetivo?.classList.remove("clp-eliminando");
}

/*
 * El aviso vive en su propia raíz de React, montada en <body> la primera vez que se usa: no depende
 * de un proveedor en el árbol (la recarga en caliente podía dejarlo desconectado).
 */
let mostrar: ((p: Eliminar) => void) | null = null;
let enEspera: Eliminar | null = null;
let montada = false;
let siguienteId = 1;

function montar() {
  if (montada || typeof document === "undefined") return;
  montada = true;
  const el = document.createElement("div");
  el.dataset.clpEliminar = "";
  document.body.append(el);
  createRoot(el).render(<AvisoEliminar />);
}

function abrir(p: Eliminar) {
  if (mostrar) mostrar(p);
  else { enEspera = p; montar(); }
}

/**
 * Eliminar con una notificación abajo al centro, como los demás avisos del sistema: primero pregunta
 * («¿Eliminar …?» con Cancelar / Eliminar) y ahí mismo pasa a «Eliminando…» y a «… se eliminó correctamente».
 */
export function useEliminar() {
  return (p: Eliminar) => abrir(p);
}

function AvisoEliminar() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const reloj = useRef<number | undefined>(undefined);

  const cerrar = () => {
    window.clearTimeout(reloj.current);
    setSaliendo(true);
    reloj.current = window.setTimeout(() => { setAviso(null); setSaliendo(false); }, SALIDA_MS);
  };

  const confirmar = async (a: Aviso) => {
    const { pedido } = a;
    setAviso({ ...a, fase: "eliminando" });
    pedido.antes?.();
    const restaurar = atenuar(pedido.ancla);
    let r: Resultado<unknown>;
    try { r = await pedido.accion(); } catch { r = { ok: false, error: "No se pudo eliminar. Intenta de nuevo." }; }
    setAviso((x) => (x?.id === a.id ? { ...x, fase: r.ok ? "listo" : "error", texto: r.ok ? pedido.mensaje : r.error } : x));
    if (r.ok) pedido.despues?.(); else restaurar();
    window.clearTimeout(reloj.current);
    reloj.current = window.setTimeout(cerrar, VISIBLE_MS);
  };

  useEffect(() => {
    mostrar = (p) => {
      window.clearTimeout(reloj.current);
      setSaliendo(false);
      setAviso({ id: siguienteId++, pedido: p, fase: "pregunta" });
    };
    const pendiente = enEspera;
    enEspera = null;
    if (pendiente) mostrar(pendiente);
    return () => { mostrar = null; };
  }, []);

  // En la pregunta: el foco va a Cancelar y Esc cancela.
  const enPregunta = aviso?.fase === "pregunta";
  useEffect(() => {
    if (!enPregunta) return;
    cancelarRef.current?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      window.clearTimeout(reloj.current);
      setSaliendo(true);
      reloj.current = window.setTimeout(() => { setAviso(null); setSaliendo(false); }, SALIDA_MS);
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [enPregunta, aviso?.id]);

  // Se coloca dentro del recuadro claro: centrada sobre el contenido, a 20 px de su borde inferior.
  const zona = useRef<HTMLDivElement>(null);
  const hayAviso = !!aviso;
  useLayoutEffect(() => {
    if (!hayAviso) return;
    const colocar = () => {
      const r = document.querySelector("main")?.getBoundingClientRect();
      const el = zona.current;
      if (!el) return;
      el.style.left = `${r ? r.left + r.width / 2 : innerWidth / 2}px`;
      el.style.bottom = `${r ? innerHeight - r.bottom + 20 : 24}px`;
    };
    colocar();
    window.addEventListener("resize", colocar);
    return () => window.removeEventListener("resize", colocar);
  }, [hayAviso]);

  const fase = aviso?.fase;

  if (!aviso || !fase) return null;
  const { pedido } = aviso;
  const bloqueado = fase === "pregunta" && pedido.bloqueo;

  return (
    <div ref={zona} className="clp-elim-zona">
      <div className={`clp-elim-aviso ${fase} ${saliendo ? "saliendo" : ""}`} role={fase === "pregunta" ? "alertdialog" : "status"} aria-live="polite" aria-labelledby="clp-elim-t">
        {/* La clave cambia con la fase: el contenido se funde al pasar de pregunta a resultado. */}
        <div key={fase} className={`clp-elim-cont ${fase === "pregunta" ? "con-acciones" : ""}`}>
          <span className="clp-elim-ico" aria-hidden>
            {fase === "eliminando" ? <span className="clp-elim-spin" /> : fase === "listo" ? <Check /> : fase === "error" ? <b>!</b> : <Trash2 />}
          </span>
          <span className="clp-elim-tx" id="clp-elim-t">
            {fase === "pregunta" ? <b>{bloqueado ? pedido.bloqueo!.texto : pedido.titulo}</b>
              : fase === "eliminando" ? <b>Eliminando…</b>
              : <b>{aviso.texto}</b>}
          </span>
          {fase === "pregunta" ? (
            <span className="clp-elim-acc">
              <button ref={cancelarRef} type="button" className="clp-elim-no" onClick={cerrar}>{bloqueado ? "Entendido" : "Cancelar"}</button>
              {bloqueado ? null : <button type="button" className="clp-elim-si" onClick={() => confirmar(aviso)}>Eliminar</button>}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
