/** Esqueleto del panel de control con el acomodo inicial de los widgets. */
export function HomeEsqueleto() {
  return (
    <div className="clp-home clp-hm-home" aria-busy="true" aria-label="Cargando el Panel de Control">
      <div className="clp-page-head clp-hm-head flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="clp-page-title">Panel de Control</h1>
          <p className="clp-hm-resumen"><span className="clp-esq" style={{ width: 420 }}><i style={{ height: 14 }} /></span></p>
        </div>
      </div>
      <div className="clp-hm" style={{ gridTemplateColumns: "minmax(0, 1.55fr) minmax(0, 1fr)", gridTemplateRows: "auto minmax(0, 1fr) minmax(0, 1fr) auto", gridTemplateAreas: '"s1 s1" "s2 s3" "s2 s4" "s5 s5"' }}>
        <div className="clp-card clp-esq-bloque" style={{ gridArea: "s1", minHeight: 136 }} />
        <div className="clp-card clp-esq-bloque" style={{ gridArea: "s2" }} />
        <div className="clp-card clp-esq-bloque" style={{ gridArea: "s3" }} />
        <div className="clp-card clp-esq-bloque" style={{ gridArea: "s4" }} />
        <div className="clp-card clp-esq-bloque" style={{ gridArea: "s5", minHeight: 69 }} />
      </div>
    </div>
  );
}
