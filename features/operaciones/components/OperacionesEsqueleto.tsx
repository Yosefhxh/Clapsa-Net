"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Plus } from "lucide-react";
import { useSession } from "@/features/session";
import { RegistroDividido } from "@/shared/components/registro/RegistroDividido";
import { EsqueletoVacioInicio } from "@/shared/components/ui/EstadoVacio";
import { Download, LayoutGrid, List, Search } from "@/shared/components/ui/iconos";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import { useRecordado } from "@/shared/hooks/useRecordado";
import { claveZoom } from "@/shared/hooks/useSinRecorte";
import { tituloPalabras } from "@/shared/utils/formato";
import { COLUMNAS_TABLERO } from "../domain/proceso";
import { esqueletoRegistroVisto, hayNuevaOperacion, marcarEsqueletoRegistro } from "../utils/nuevaOperacion";

const FILTROS = ["Todas", "Importación", "Exportación", "Semáforo Rojo", "Cerradas"];

/**
 * Esqueleto de Operaciones mientras llegan los datos. Tiene la misma forma que la vista real
 * (encabezado, barra de búsqueda, franja de estados y cuadrícula) y dibuja la misma cantidad de
 * fichas que había la última vez, con su mismo acomodo: al llegar los datos solo se llenan.
 */
export function OperacionesEsqueleto() {
  // Desde «Nueva operación» en otra sección se entra directo al registro: su esqueleto, no el de las fichas.
  return hayNuevaOperacion() ? <RegistroOperacionEsqueleto /> : <ListaEsqueleto />;
}

const VACIO = "\u00a0";

/** Esqueleto del registro de operación: misma barra, columnas y tarjetas; hace la entrada de la maqueta. */
function RegistroOperacionEsqueleto() {
  const router = useRouter();
  // La primera vez entra con la animación de la maqueta; la copia que sostiene TrasEsqueleto ya está visible.
  const [yaVisible] = useState(esqueletoRegistroVisto);
  useLayoutEffect(() => { marcarEsqueletoRegistro(); }, []);
  return (
    <RegistroDividido
      sinEntrada={yaVisible}
      avatar={<span className="clp-av clp-rcf-vacio"><BriefcaseBusiness aria-hidden /></span>}
      folio={VACIO}
      nombre={{ valor: "", vacio: "Cliente" }}
      datos={[
        { etiqueta: "RFC", valor: "", vacio: "por capturar" },
        { valor: "", vacio: "Aduana" },
        { etiqueta: "Ped.", valor: "", vacio: "por asignar" },
      ]}
      estado={{ texto: "Preparando registro", tono: "neutro", cargando: true }}
      etiquetaVolver="Volver a Operaciones"
      onVolver={() => router.push("/operaciones")}
      izquierda={() => (
        <div className="clp-ru-panel clp-ro-panel" aria-busy="true">
          <div className="clp-ru-h"><h3>Cliente e importador</h3><small>Si aún no se confirma, déjalo para después: la operación queda en espera de cliente.</small></div>
          <div className="clp-esq clp-ro-esq-lista">
            <i className="buscar" />
            {Array.from({ length: 5 }, (_, k) => <div key={k}><i className="av" /><span><i className="l" /><i className="c" /></span></div>)}
          </div>
        </div>
      )}
    >
      <div className="clp-rc-card clp-ro-embarque">
        <div className="clp-rc-card-h"><h3>Embarque</h3></div>
        <div className="clp-rc-grid clp-esq">{Array.from({ length: 6 }, (_, k) => <div key={k} className="clp-rf"><i className="et" /><i className="in" /></div>)}</div>
      </div>
      <div className="clp-rc-card clp-ro-pedimento">
        <div className="clp-rc-card-h"><h3>Pedimento y expediente</h3></div>
        <div className="clp-esq clp-ro-esq-ped"><i /><i /><i /></div>
      </div>
    </RegistroDividido>
  );
}

function ListaEsqueleto() {
  const { puede } = useSession();
  const pantalla = usePantalla();
  const porPagina = usePorPagina(6);
  const total = useRecordado("operaciones", porPagina);
  const angosta = pantalla === "tableta" || pantalla === "celular";
  // Mismo cálculo que la cuadrícula real (OperacionesVista).
  const n = total === undefined ? 0 : Math.min(total, porPagina);
  // Mismo tamaño con el que quedaron las fichas la última vez (si no cabían, se encogieron): al llegar los datos no se acomoda nada.
  const zoomGuardado = useRecordado(claveZoom("operaciones", n), 1);
  const zoomEsq = total !== undefined && zoomGuardado && zoomGuardado < 1 ? zoomGuardado : undefined;
  const detallada = n === 1 || (n <= 3 && !angosta);
  const clase = n === 1 ? "g1" : detallada ? (n === 2 ? "g2" : "g3") : n <= 4 ? "g4" : n <= 6 ? "g6" : "gmas";
  const paginas = total ? Math.ceil(total / porPagina) : 0;

  return (
    <div className="clp-cli clp-ops clp-esq-raiz" aria-busy="true" aria-label="Cargando Operaciones">
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">Operaciones</h1>
        <div className="flex flex-wrap gap-2" inert>
          <button type="button" className="clp-btn clp-btn-secondary"><Download className="h-4 w-4" /> Exportar</button>
          {puede("operaciones.operar") ? <button type="button" className="clp-btn clp-btn-primary"><Plus className="h-4 w-4" /> Nueva Operación</button> : null}
        </div>
      </div>
      <div className="clp-card clp-dt clp-dt-alt clp-dt-flotante clp-cli-tabla" aria-hidden="true" inert>
        <div className="clp-dt-toolbar">
          <label className="clp-dt-buscar">
            <Search className="h-4 w-4" aria-hidden />
            <input type="search" readOnly placeholder="Folio, cliente, pedimento o contenedor" />
          </label>
          <div className="clp-dt-chips">
            {FILTROS.map((f, i) => <button key={f} type="button" className="clp-dt-chip" aria-pressed={i === 0}>{f}</button>)}
          </div>
          <span className="flex-1" />
          {pantalla === "celular" ? null : (
            <div className="clp-vista-sw">
              <button type="button" aria-pressed="true"><LayoutGrid aria-hidden /></button>
              <button type="button" aria-pressed="false"><List aria-hidden /></button>
            </div>
          )}
        </div>
        <div className="clp-dt-altcont" style={zoomEsq ? { zoom: zoomEsq } : undefined}>
          {n ? (
            <div className="clp-opg-cont">
              {total === 1 ? null : (
                <div className="clp-opf">
                  {COLUMNAS_TABLERO.map((c) => (
                    <button key={c.id} type="button" className="clp-opf-e cero" style={{ "--c": c.color } as React.CSSProperties}>
                      <span className="clp-opf-t"><i />{tituloPalabras(c.nombre)}</span>
                      <span className="clp-opf-b" />
                    </button>
                  ))}
                </div>
              )}
              <div className={`clp-opg ${clase} clp-esq`}>
                {Array.from({ length: n }, (_, k) => (
                  <div key={k} className="clp-opc clp-opc-esq">
                    <div className="clp-opc-esq-h"><i className="f" /><i className="p" /></div>
                    <div className="clp-opc-esq-cli"><i className="av" /><div><i className="l" /><i className="c" /></div></div>
                    <div className="clp-opc-esq-segs">{Array.from({ length: 6 }, (_, s) => <i key={s} />)}</div>
                    <div className="clp-opc-esq-pie"><i className="l" /><i className="c" /></div>
                  </div>
                ))}
              </div>
              {paginas ? (
                <nav className="clp-alt-pag">
                  <button type="button" className="clp-ap-btn" disabled><span aria-hidden>‹</span></button>
                  <span>Página <b>1</b> de <b>{paginas}</b></span>
                  <button type="button" className="clp-ap-btn" disabled={paginas <= 1}><span aria-hidden>›</span></button>
                </nav>
              ) : null}
            </div>
          ) : total === 0 ? <EsqueletoVacioInicio /> : null}
        </div>
      </div>
    </div>
  );
}
