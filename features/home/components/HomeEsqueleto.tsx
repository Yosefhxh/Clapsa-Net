"use client";

import { Plus } from "lucide-react";
import { useSession } from "@/features/session";
import { GripVertical } from "@/shared/components/ui/iconos";
import { useRecordado } from "@/shared/hooks/useRecordado";
import { tituloPalabras } from "@/shared/utils/formato";
import { ACOMODO_INICIAL, geometria, LUGARES, NOMBRE_WIDGET, PANEL_RECORDADO, type Acomodo } from "../panel";

/**
 * Esqueleto del panel de control con el acomodo que el usuario dejó la última vez: cada widget en su
 * lugar, con su título; solo el contenido espera a los datos.
 */
export function HomeEsqueleto() {
  const { puede } = useSession();
  const acomodo = useRecordado<Acomodo>(PANEL_RECORDADO, ACOMODO_INICIAL);
  const g = acomodo ? geometria(acomodo) : null;

  return (
    <div className="clp-home clp-hm-home clp-esq-raiz" aria-busy="true" aria-label="Cargando el Panel de Control">
      <div className="clp-page-head clp-hm-head flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="clp-page-title">Panel de Control</h1>
          <p className="clp-hm-resumen clp-esq"><i style={{ width: 420, maxWidth: "100%", height: 14 }} /></p>
        </div>
        <div className="flex flex-wrap items-center gap-2" inert>
          <button type="button" className="clp-ord-btn"><GripVertical aria-hidden /> Personalizar Orden</button>
          {puede("operaciones.operar") ? <button type="button" className="clp-btn clp-btn-primary"><Plus className="h-4 w-4" /> Nueva Operación</button> : null}
        </div>
      </div>
      {acomodo && g ? (
        <div className="clp-hm" style={{ gridTemplateColumns: g.cols, gridTemplateRows: g.filas, gridTemplateAreas: g.areas }} aria-hidden="true">
          {LUGARES.map((s) => {
            const w = acomodo[s];
            if (!w) return null;
            const t = g.tam[s]!;
            return (
              <section key={s} className={`clp-card clp-hm-wg clp-hm-esq clp-hm-t-${t} clp-hm-w-${w}`} style={{ gridArea: s }}>
                <div className="clp-hm-cont">
                  <div className="clp-hm-h"><h3>{tituloPalabras(NOMBRE_WIDGET[w])}</h3></div>
                  <div className="clp-hm-esq-cuerpo clp-esq">
                    {t === "franja"
                      ? <div className="clp-hm-esq-fila">{Array.from({ length: w === "act" ? 3 : 6 }, (_, k) => <i key={k} />)}</div>
                      : Array.from({ length: t === "grande" ? 5 : 3 }, (_, k) => <i key={k} className="ren" />)}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
