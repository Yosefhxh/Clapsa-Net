"use client";

import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { entrarRegistro } from "@/shared/utils/viajeRegistro";
import { ChevronLeft } from "lucide-react";

/** Dato de la barra en una sola línea, como en la maqueta: «RFC por capturar», «Logística», «Ped. por asignar». */
export interface DatoBarra {
  /** Prefijo pequeño antes del valor («RFC», «Ped.»). */
  etiqueta?: string;
  valor: string;
  /** Texto gris cuando aún no hay valor. */
  vacio?: string;
  mono?: boolean;
}

export interface EstadoBarra {
  texto: string;
  tono: "ok" | "alerta" | "info" | "neutro";
  cargando?: boolean;
}

interface Props {
  /** Folio a la izquierda (clientes y operaciones) y su etiqueta (IMPO / EXPO). */
  folio?: string;
  etiquetaFolio?: ReactNode;
  /** Avatar o ícono de la ficha en vivo, junto al nombre. */
  avatar: ReactNode;
  /** Nombre del registro; mientras no hay, se ve en gris («Razón social», «Cliente», «Nombre»). */
  nombre: { valor: string; vacio: string };
  datos: DatoBarra[];
  estado: EstadoBarra;
  editando?: boolean;
  guardando?: boolean;
  etiquetaVolver: string;
  onVolver: () => void;
  /** Columna izquierda; recibe si hay un archivo arrastrándose encima del registro. */
  izquierda: (encima: boolean) => ReactNode;
  /** Al soltar un archivo en cualquier parte del registro. */
  alSoltarArchivo?: (archivo: File) => void;
  error?: string;
  /** Tarjetas de la columna derecha; la última lleva el pie de acciones. */
  children: ReactNode;
  /** Ya visible desde el primer cuadro: su esqueleto hizo la entrada y aquí solo se llenan los datos. */
  sinEntrada?: boolean;
}

/**
 * Registro en vista dividida (clientes, proveedores, usuarios): ficha en vivo arriba,
 * documento a la izquierda y formulario a la derecha, ocupando todo el marco.
 */
export function RegistroDividido({ folio, etiquetaFolio, avatar, nombre, datos, estado, editando, guardando, etiquetaVolver, onVolver, izquierda, alSoltarArchivo, error, children, sinEntrada }: Props) {
  const [on, setOn] = useState(!!sinEntrada);
  const [encima, setEncima] = useState(false);

  // Entrada como en la maqueta: la barra viaja desde el clic y el cuerpo pasa por un esqueleto.
  // Si llegó desde otra sección con su esqueleto ya visible (sinEntrada), no se repite.
  const raiz = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!sinEntrada && raiz.current) entrarRegistro(raiz.current);
  }, [sinEntrada]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Esc regresa a la lista (si no hay un modal abierto encima ni se está guardando).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !guardando && !document.querySelector(".clp-morph, .clp-cf-fondo")) onVolver(); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [guardando, onVolver]);

  const arrastre = alSoltarArchivo
    ? {
        onDragOver: (e: DragEvent) => { e.preventDefault(); setEncima(true); },
        onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false); },
        onDrop: (e: DragEvent) => { e.preventDefault(); setEncima(false); const f = e.dataTransfer.files[0]; if (f && !guardando) alSoltarArchivo(f); },
      }
    : {};

  return (
    <div ref={raiz} className={`clp-rc ${on ? "on" : ""} ${guardando ? "clp-rc-guardando" : ""}`} {...arrastre}>
      {/* Barra en una sola línea, como la del expediente: ‹ · folio · nombre · datos · estado. */}
      <section className="clp-card clp-op-barra clp-ob3 clp-rc-barra clp-rcb">
        <button type="button" className="clp-ob3-volver" onClick={onVolver} disabled={guardando} title={etiquetaVolver} aria-label={etiquetaVolver}><ChevronLeft aria-hidden /></button>
        {folio ? <div className="clp-ob3-i clp-ob3-ref"><b className="clp-mono">{folio}</b>{etiquetaFolio}</div> : null}
        <div className="clp-ob3-i clp-ob3-cli">
          <span className="clp-rcf-av">{avatar}</span>
          <b key={nombre.valor ? "v" : "p"} className={`clp-ob3-cli-n ${nombre.valor ? "clp-rcf-entra" : "clp-rcf-pend"}`}>{nombre.valor || nombre.vacio}</b>
        </div>
        {datos.map((d, i) => (
          <div key={i} className="clp-ob3-i clp-ob3-suave">
            {d.etiqueta ? <em>{d.etiqueta}</em> : null}
            <b key={d.valor || "vacio"} className={`${d.mono && d.valor ? "clp-mono" : ""} ${d.valor ? "clp-rcf-entra" : "clp-rcf-pend"}`}>{d.valor || d.vacio || "—"}</b>
          </div>
        ))}
        {editando ? <span className="clp-rcf-modo">Editando</span> : null}
        <span className={`clp-pill clp-pill-${estado.tono} clp-rcf-estado ${estado.cargando ? "clp-pill-sin-punto" : ""}`} role="status">
          {estado.cargando ? <span className="clp-rd-spin" aria-hidden /> : null}
          {estado.texto}
        </span>
      </section>
      <div className="clp-rc-split">
        <section className="clp-rc-izq" aria-label="Documento">{izquierda(encima)}</section>
        <section className="clp-rc-der">
          {error ? <div className="clp-rc-error" role="alert">{error}</div> : null}
          {children}
        </section>
      </div>
    </div>
  );
}

/** Pie de acciones de la última tarjeta del registro. */
export function PieRegistro({ children }: { children: ReactNode }) {
  return <div className="clp-rc-acciones">{children}</div>;
}
