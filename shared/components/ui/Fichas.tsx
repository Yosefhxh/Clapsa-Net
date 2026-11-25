import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { ExternalLink, FileText } from "@/shared/components/ui/iconos";

/**
 * Fichas de catálogo (clientes, proveedores y usuarios) que cambian de forma según cuántas hay en la página:
 * 1 = completa, 2 = media, 3 = en columna, 4 = horizontal (2 × 2) y 5 o más = tarjeta chica.
 */
export type FormatoFicha = "completa" | "media" | "columna" | "horizontal" | "chica";

/** En tableta y celular, con 2 o más registros, siempre tarjeta chica: las fichas detalladas no caben a lo ancho. */
export const formatoFicha = (n: number, angosta = false): FormatoFicha =>
  n === 1 ? "completa" : angosta ? "chica" : n === 2 ? "media" : n === 3 ? "columna" : n === 4 ? "horizontal" : "chica";

/** Clases de la cuadrícula: columnas y filas según la cantidad, siempre a todo el alto. */
export const claseCuadricula = (n: number) =>
  n === 1 ? "ad1" : n === 2 ? "ad2 ad-media" : n === 3 ? "ad3 ad-media" : n === 4 ? "ad4 ad-media" : n === 5 ? "ad5" : n === 6 ? "ad6" : n === 7 ? "ad7" : "ad8";

/** `chica`: tarjetas chicas aunque sean menos de 5 (tableta y celular), sin los ajustes de las fichas detalladas. */
export function CuadriculaFichas({ n, chica = false, className = "", children }: { n: number; chica?: boolean; className?: string; children: ReactNode }) {
  return <div className={`clp-mgrid ${claseCuadricula(chica ? Math.max(n, 5) : n)} ${className}`}>{children}</div>;
}

const CLASE_FORMATO: Record<Exclude<FormatoFicha, "chica">, string> = {
  completa: "",
  media: "clp-mc-media",
  columna: "clp-mc-media clp-mc-col",
  horizontal: "clp-mc-media clp-mc-col clp-mc-hor",
};

/** Marco de la ficha: encabezado, cuerpo que se ajusta al alto y pie con acciones (y resumen en la horizontal). */
export function Ficha({ formato, cabeza, pie, resumen, apagada, className = "", children }: {
  formato: Exclude<FormatoFicha, "chica">;
  cabeza: ReactNode;
  pie?: ReactNode;
  resumen?: ReactNode;
  apagada?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <article className={`clp-mcard clp-mc-full ${CLASE_FORMATO[formato]} ${apagada ? "apagada" : ""} ${className}`}>
      <div className="clp-mm-head clp-mcf-head">{cabeza}</div>
      <div className="clp-mm-body clp-mcf-body">{children}</div>
      {pie || resumen ? (
        <div className="clp-mm-acc clp-mcf-acc">
          {formato === "horizontal" && resumen ? <span className="clp-fx-hor-res">{resumen}</span> : null}
          {pie}
        </div>
      ) : null}
    </article>
  );
}

export function FichaCabeza({ avatar, ceja, titulo, sub, pills }: { avatar: ReactNode; ceja: ReactNode; titulo: ReactNode; sub?: ReactNode; pills?: ReactNode }) {
  return (
    <>
      {avatar}
      <div className="clp-mm-tit">
        <div className="clp-mm-eyebrow">{ceja}</div>
        <h3>{titulo}</h3>
        {sub ? <div className="clp-fx-cab-sub">{sub}</div> : null}
      </div>
      {pills ? <div className="clp-mm-pills">{pills}</div> : null}
    </>
  );
}

export const FxStat = ({ valor, etiqueta, aviso }: { valor: ReactNode; etiqueta: string; aviso?: boolean }) => (
  <div className={`clp-fx-stat ${aviso ? "aviso" : ""}`}><b>{valor}</b><small>{etiqueta}</small></div>
);

export const FxFila = ({ etiqueta, children, mono }: { etiqueta: string; children: ReactNode; mono?: boolean }) => (
  <div className="clp-fx-fila"><small>{etiqueta}</small><b className={mono ? "clp-mono" : ""}>{children}</b></div>
);

/** Renglón con palomita (ok), aviso (pen), tache (no) o neutro (neu). */
export const FxCheck = ({ estado, texto, valor }: { estado: "ok" | "pen" | "no" | "neu"; texto: ReactNode; valor?: ReactNode }) => (
  <div className={`clp-fx-check ${estado}`}>
    <i>{estado === "ok" || estado === "neu" ? <Check aria-hidden /> : estado === "pen" ? "!" : "✕"}</i>
    <span>{texto}</span>
    {valor !== undefined ? <b>{valor}</b> : null}
  </div>
);

export const FxMiniChk = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <span className={`clp-fx-mini-chk ${ok ? "ok" : "pen"}`}>{ok ? <Check aria-hidden /> : "!"}{children}</span>
);

export const FxRen = ({ icono, className = "", children }: { icono?: ReactNode; className?: string; children: ReactNode }) => (
  <div className={`clp-fx-ren ${className}`}>{icono}<span>{children}</span></div>
);

/** Acceso a la constancia de situación fiscal: abre el visor (alAbrir) o el PDF si existe. */
export function FxDoc({ href, estado, aviso, alAbrir }: { href: string | null; estado: string; aviso?: boolean; alAbrir?: (origen: HTMLElement) => void }) {
  const contenido = (
    <>
      <span className="clp-fx-doc-ico"><FileText aria-hidden /></span>
      <span><b>Constancia de Situación Fiscal</b><small className={aviso ? "aviso" : ""}>{estado}</small></span>
      <span className="clp-fx-doc-ir">{href ? <ExternalLink aria-hidden /> : null}</span>
    </>
  );
  if (href && alAbrir) return <button type="button" className="clp-fx-doc" onClick={(e) => alAbrir(e.currentTarget)}>{contenido}</button>;
  return href
    ? <a className="clp-fx-doc" href={href} target="_blank" rel="noreferrer">{contenido}</a>
    : <div className="clp-fx-doc sin">{contenido}</div>;
}

/** Resumen del pie de la ficha horizontal: «2 operaciones · 1 activa · $0.00 facturado». */
export const FxResumen = ({ partes }: { partes: [ReactNode, string][] }) => (
  <>{partes.map(([v, t], i) => <span key={i}>{i ? <i>·</i> : null}<b>{v}</b>{t ? ` ${t}` : ""}</span>)}</>
);

/** Casa para el domicilio en las fichas compactas. */
export const IcoCasa = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /></svg>
);
