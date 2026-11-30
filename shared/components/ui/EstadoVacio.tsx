import Link from "next/link";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Search } from "@/shared/components/ui/iconos";

export interface PasoInicio {
  icono: ReactNode;
  titulo: string;
  texto: string;
  /** Avance del paso: «✓ 2 clientes listos». Sin avance se muestra «○ Pendiente». */
  hecho?: { n: number; uno: string; varios: string } | null;
  /** Ruta a la que lleva el paso al tocarlo. */
  href?: string;
}

/** Sección sin registros: «Cómo empezar» con 3 pasos numerados. */
export function VacioInicio({ icono, titulo, texto, pasos }: { icono: ReactNode; titulo: string; texto: string; pasos: PasoInicio[] }) {
  return (
    <div className="clp-vac-inicio">
      <div className="clp-vac-cab">
        <span className="clp-vac-ico">{icono}</span>
        <b>{titulo}</b>
        <small>{texto}</small>
      </div>
      <div className="clp-vac-pasos">
        {pasos.map((p, i) => {
          const contenido = (
            <>
              <span className="clp-vac-num">{i + 1}</span>
              <span className="clp-vac-pico">{p.icono}</span>
              <b>{p.titulo}</b>
              <small>{p.texto}</small>
              {p.hecho && p.hecho.n > 0 ? (
                <span className="clp-vac-est ok"><Check aria-hidden />{p.hecho.n} {p.hecho.n === 1 ? p.hecho.uno : p.hecho.varios}</span>
              ) : (
                <span className="clp-vac-est">○ Pendiente</span>
              )}
            </>
          );
          return p.href ? (
            <Link key={i} href={p.href} className="clp-vac-paso ir">{contenido}</Link>
          ) : (
            <div key={i} className="clp-vac-paso">{contenido}</div>
          );
        })}
      </div>
    </div>
  );
}

/** Esqueleto de «Cómo empezar»: misma forma y medidas que `VacioInicio`, para que al llegar los datos solo se llene. */
export function EsqueletoVacioInicio() {
  return (
    <div className="clp-dt-alt-vacia">
      <div className="clp-vac-inicio clp-vac-esq clp-esq">
        <div className="clp-vac-cab">
          <i className="ico" />
          <i className="ti" />
          <i className="tx" />
          <i className="tx2" />
        </div>
        <div className="clp-vac-pasos">
          {[0, 1, 2].map((k) => (
            <div key={k} className="clp-vac-paso">
              <i className="num" />
              <i className="pico" />
              <i className="ti" />
              <div className="tx"><i /><i className="c" /></div>
              <i className="est" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Filtro o búsqueda sin resultados, con botón para limpiar. */
export function VacioFiltro({ busqueda, etiquetas = [], alLimpiar }: { busqueda: string; etiquetas?: string[]; alLimpiar: () => void }) {
  return (
    <div className="clp-vac-filtro">
      <span className="clp-vac-lupa"><Search aria-hidden /></span>
      <b>{busqueda ? `Sin resultados para «${busqueda}»` : "No hay registros con este filtro"}</b>
      {etiquetas.length ? <div className="clp-vac-etq">{etiquetas.map((t) => <span key={t}>{t}</span>)}</div> : null}
      <button type="button" className="clp-link" onClick={alLimpiar}>Limpiar Filtros</button>
    </div>
  );
}
