import { Children, Fragment, type ReactNode } from "react";

/**
 * Desglose de una fila de tabla: franja blanca con 5 celdas alineadas por arriba.
 * Los títulos quedan a la misma altura, el espacio sobrante se reparte por igual
 * con una divisoria al centro, y la última celda va alineada a la derecha.
 */
export function FranjaDetalle({ children }: { children: ReactNode }) {
  const celdas = Children.toArray(children).filter(Boolean);
  return (
    <div className="clp-dfr">
      {celdas.map((c, i) => (
        <Fragment key={i}>
          {i > 0 ? <i className="clp-dfr-sep" aria-hidden="true" /> : null}
          {c}
        </Fragment>
      ))}
    </div>
  );
}

/** Celda de identidad: título, avatar y nombre con sus datos. */
export function CeldaIdentidad({ titulo, avatar, nombre, sub, extra }: { titulo: string; avatar: ReactNode; nombre: ReactNode; sub?: ReactNode; extra?: ReactNode }) {
  return (
    <section className="clp-dfr-c clp-dfr-id">
      <small className="clp-dfr-t">{titulo}</small>
      <div className="clp-dfr-id-in">
        {avatar}
        <div className="clp-dfr-id-t">
          <b>{nombre}</b>
          {sub ? <small>{sub}</small> : null}
          {extra ? <div className="clp-dfr-id-x">{extra}</div> : null}
        </div>
      </div>
    </section>
  );
}

/** Celda de datos: título, contenido principal y una línea secundaria opcional. */
export function CeldaDetalle({ titulo, children, secundario }: { titulo: string; children: ReactNode; secundario?: ReactNode }) {
  return (
    <section className="clp-dfr-c">
      <small className="clp-dfr-t">{titulo}</small>
      <div className="clp-dfr-v">{children}</div>
      {secundario ? <div className="clp-dfr-s">{secundario}</div> : null}
    </section>
  );
}
