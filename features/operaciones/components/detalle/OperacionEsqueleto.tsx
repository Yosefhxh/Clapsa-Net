import Link from "next/link";
import { ChevronLeft } from "lucide-react";

const PESTANAS = ["Proceso", "Datos Generales", "Pagos a Terceros", "Cuenta de Gastos", "Bitácora"];

/**
 * Esqueleto del expediente con la forma real: barra de la operación, pestañas, lista de las 8 etapas
 * y la etapa abierta. «Volver» ya funciona mientras cargan los datos.
 */
export function OperacionEsqueleto() {
  return (
    <div className="clp-op-detalle clp-esq-raiz" aria-busy="true" aria-label="Cargando Operación">
      <section className="clp-card clp-op-barra clp-ob3">
        <Link href="/operaciones" className="clp-ob3-volver" title="Volver a Operaciones" aria-label="Volver a Operaciones"><ChevronLeft aria-hidden /></Link>
        <div className="clp-ob3-i clp-ob3-ref clp-esq"><i className="fo" /><i className="tg" /></div>
        <div className="clp-ob3-i clp-ob3-cli clp-esq"><i className="av" /><i className="cl" /></div>
        <div className="clp-ob3-i clp-ob3-suave clp-esq"><i className="dt" /></div>
        <div className="clp-ob3-i clp-ob3-suave clp-esq"><i className="dt" /></div>
        <div className="clp-ob3-i clp-ob3-suave clp-esq"><i className="dt" /></div>
        <span className="clp-ob3-esq-etapa clp-esq"><i /></span>
      </section>

      <div className="clp-op-tabs" aria-hidden="true" inert>
        <nav className="clp-tabs2">
          {PESTANAS.map((t, i) => <button key={t} type="button" role="tab" aria-selected={i === 0}>{t}</button>)}
        </nav>
      </div>

      <div className="clp-ox-cuerpo" aria-hidden="true">
        <div className="clp-op-panel">
          <div className="clp-pe">
            <nav className="clp-card clp-pe-nav clp-esq">
              <div className="clp-pe-sel"><i className="sel" /></div>
              <div className="clp-pe-etapas">
                {Array.from({ length: 8 }, (_, k) => ( /* el esqueleto dibuja 8 (importación); exportación tiene 6 */
                  <span key={k} className="clp-pe-esq-et"><span className="clp-pe-n">{k + 1}</span><i /></span>
                ))}
              </div>
            </nav>
            <section className="clp-card clp-pe-etapa clp-esq">
              <div className="clp-pe-h"><div className="clp-pe-esq-tit"><i className="t" /><i className="s" /></div><i className="pl" /></div>
              <div className="clp-pe-cuerpo">
                <div className="clp-pe-esq-pasos">{Array.from({ length: 4 }, (_, k) => <div key={k}><i className="d" /><i className="l" /><i className="e" /></div>)}</div>
                <i className="blq" />
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
