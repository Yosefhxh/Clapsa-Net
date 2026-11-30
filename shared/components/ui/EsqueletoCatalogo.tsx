"use client";

import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { useSession } from "@/features/session";
import type { Permiso } from "@/shared/auth/permisos";
import { Download, LayoutGrid, List, Search } from "@/shared/components/ui/iconos";
import { EsqueletoVacioInicio } from "@/shared/components/ui/EstadoVacio";
import { CuadriculaFichas, Ficha, FichaCabeza, formatoFicha } from "@/shared/components/ui/Fichas";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import { useRecordado } from "@/shared/hooks/useRecordado";
import { claveZoom } from "@/shared/hooks/useSinRecorte";

type TipoTarjeta = "catalogo" | "usuario";

interface Props {
  titulo: string;
  /** Botón principal del encabezado (p. ej. «Registrar Cliente») y el permiso que lo muestra. */
  primario: string;
  permiso?: Permiso;
  /** Pestañas u otra pieza entre el título y la barra (Clientes: Directo / Forwarder). */
  antes?: ReactNode;
  placeholder: string;
  filtros: string[];
  /** Misma clave que `recordarComo` de la tabla: cuántos registros había la última vez. */
  recordarComo: string;
  tarjeta?: TipoTarjeta;
}

/**
 * Esqueleto de un catálogo (Clientes, Proveedores, Usuarios) con la forma exacta de la vista real:
 * encabezado con sus botones, barra de búsqueda con filtros y la misma cantidad y formato de fichas
 * que había la última vez (1 completa, 2–4 medianas, 5 o más chicas). Al llegar los datos solo se llenan.
 */
export function EsqueletoCatalogo({ titulo, primario, permiso, antes, placeholder, filtros, recordarComo, tarjeta = "catalogo" }: Props) {
  const { puede } = useSession();
  const pantalla = usePantalla();
  const porPagina = usePorPagina(8);
  const total = useRecordado(recordarComo, porPagina);
  const angosta = pantalla === "tableta" || pantalla === "celular";
  const n = total === undefined ? 0 : Math.min(total, porPagina);
  // Mismo tamaño con el que quedaron las fichas la última vez (si no cabían, se encogieron): al llegar los datos no se acomoda nada.
  const zoomGuardado = useRecordado(claveZoom(recordarComo, n), 1);
  const zoomEsq = total !== undefined && zoomGuardado && zoomGuardado < 1 ? zoomGuardado : undefined;
  const formato = formatoFicha(n, angosta);
  const paginas = total ? Math.ceil(total / porPagina) : 0;

  const chica = (k: number) => tarjeta === "usuario" ? (
    <article key={k} className="clp-mcard clp-mu-card clp-mc-esq">
      <div className="clp-mu-top" />
      <div className="clp-mu-av"><i className="avr" /></div>
      <i className="nom" />
      <i className="cor" />
      <div className="clp-mu-badges"><i className="pl" /><i className="pl" /></div>
      <div className="clp-mu-pie"><i className="v" /><i className="s" /></div>
    </article>
  ) : (
    <article key={k} className="clp-mcard clp-mc-esq">
      <div className="clp-mc-top"><i className="av" /><i className="pl" /></div>
      <div className="clp-mc-cuerpo"><i className="nom" /><i className="cor" /></div>
      <div className="clp-mc-pie"><div><i className="s" /><i className="v" /></div><div className="der"><i className="s" /><i className="v" /></div></div>
    </article>
  );

  const detallada = (k: number) => (
    <Ficha
      key={k}
      formato={formato === "chica" ? "media" : formato}
      className="clp-mc-esq"
      cabeza={<FichaCabeza avatar={<i className="av" />} ceja={<i className="ce" />} titulo={<i className="ti" />} pills={<i className="pl" />} />}
      pie={<i className="bt" />}
    >
      <div className="clp-fx-esq">
        <div className="clp-fx-esq-stats"><i /><i /><i /></div>
        <i className="l" /><i className="c" /><i className="l" />
      </div>
    </Ficha>
  );

  const fichas = Array.from({ length: n }, (_, k) => k);

  return (
    <div className="clp-cli clp-esq-raiz" aria-busy="true" aria-label={`Cargando ${titulo}`}>
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">{titulo}</h1>
        <div className="flex flex-wrap gap-2" inert>
          <button type="button" className="clp-btn clp-btn-secondary"><Download className="h-4 w-4" /> Exportar</button>
          {!permiso || puede(permiso) ? <button type="button" className="clp-btn clp-btn-primary"><Plus className="h-4 w-4" /> {primario}</button> : null}
        </div>
      </div>
      {antes}
      <div className="clp-card clp-dt clp-dt-alt clp-dt-flotante clp-cli-tabla" aria-hidden="true" inert>
        <div className="clp-dt-toolbar">
          <label className="clp-dt-buscar">
            <Search className="h-4 w-4" aria-hidden />
            <input type="search" readOnly placeholder={placeholder} />
          </label>
          <div className="clp-dt-chips">
            {filtros.map((f, i) => <button key={f} type="button" className="clp-dt-chip" aria-pressed={i === 0}>{f}</button>)}
          </div>
          <span className="flex-1" />
          {pantalla === "celular" ? null : (
            <div className="clp-vista-sw">
              <button type="button" aria-pressed="true"><LayoutGrid aria-hidden /></button>
              <button type="button" aria-pressed="false"><List aria-hidden /></button>
            </div>
          )}
        </div>
        <div className="clp-dt-altcont clp-esq" style={zoomEsq ? { zoom: zoomEsq } : undefined}>
          {n ? (
            formato === "chica"
              ? <CuadriculaFichas n={n} chica>{fichas.map(chica)}</CuadriculaFichas>
              : <CuadriculaFichas n={n} className={tarjeta === "usuario" && n > 1 ? "clp-usr-grid" : ""}>{fichas.map(detallada)}</CuadriculaFichas>
          ) : total === 0 ? <EsqueletoVacioInicio /> : null}
          {paginas ? (
            <nav className="clp-alt-pag">
              <button type="button" className="clp-ap-btn" disabled><span aria-hidden>‹</span></button>
              <span>Página <b>1</b> de <b>{paginas}</b></span>
              <button type="button" className="clp-ap-btn" disabled={paginas <= 1}><span aria-hidden>›</span></button>
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}
