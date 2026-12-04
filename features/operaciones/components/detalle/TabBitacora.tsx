"use client";

import { useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import type { TipoEvento } from "@prisma/client";
import type { EventoBitacora } from "../../types/vistas";

const ZONA = "America/Mexico_City";
const ETIQUETA_TIPO: Record<TipoEvento, string> = {
  OPERACION: "Operación",
  ASIGNACION: "Asignación",
  DOCUMENTO: "Documentos",
  ETAPA: "Etapas",
  COSTO: "Costos",
};
const COLOR_TIPO: Record<TipoEvento, string> = {
  OPERACION: "#A3ADBF",
  ASIGNACION: "#8C6FD1",
  DOCUMENTO: "#7B9BE8",
  ETAPA: "#2A48A6",
  COSTO: "#E0A33A",
};
const TIPOS = Object.keys(ETIQUETA_TIPO) as TipoEvento[];

const fmtClave = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false });
const fmtNum = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, day: "numeric" });
const fmtMes = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, month: "short" });
const fmtSemana = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, weekday: "long" });
const fmtLargo = new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, day: "numeric", month: "long" });

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const mes = (d: Date) => mayuscula(fmtMes.format(d).replace(".", ""));

interface Dia { clave: string; fecha: Date; eventos: EventoBitacora[] }

/** Bitácora agrupada por días: una tarjeta por día y su detalle al tocarla. */
export function TabBitacora({ eventos }: { eventos: EventoBitacora[] }) {
  const [tipo, setTipo] = useState<TipoEvento | null>(null);
  const [dia, setDia] = useState<string | null>(null);

  const filtrados = useMemo(() => [...eventos].filter((e) => !tipo || e.tipo === tipo).sort((a, b) => b.fecha.localeCompare(a.fecha)), [eventos, tipo]);
  const dias = useMemo<Dia[]>(() => {
    const m = new Map<string, Dia>();
    for (const e of filtrados) {
      const f = new Date(e.fecha), clave = fmtClave.format(f);
      if (!m.has(clave)) m.set(clave, { clave, fecha: f, eventos: [] });
      m.get(clave)!.eventos.push(e);
    }
    return [...m.values()];
  }, [filtrados]);
  const elegido = dias.find((d) => d.clave === dia) ?? null;
  const n = dias.length;
  const clase = n === 1 ? "d1" : n === 2 ? "d2" : n === 3 ? "d3" : n <= 6 ? "d6" : "dmas";

  return (
    <section className="clp-card clp-bit">
      <div className="clp-bit-h">
        <h3>Bitácora</h3>
        <div className="clp-bit-filtros" role="group" aria-label="Filtrar por tipo">
          <button type="button" aria-pressed={tipo === null} onClick={() => { setTipo(null); setDia(null); }}>Todo <span>{eventos.length}</span></button>
          {TIPOS.map((t) => (
            <button key={t} type="button" aria-pressed={tipo === t} onClick={() => { setTipo(tipo === t ? null : t); setDia(null); }}>
              {ETIQUETA_TIPO[t]} <span>{eventos.filter((e) => e.tipo === t).length}</span>
            </button>
          ))}
        </div>
      </div>

      {!n ? (
        <div className="clp-bit-vacio">Sin movimientos{tipo ? " de este tipo" : ""}.</div>
      ) : elegido ? (
        <>
          <div className="clp-bd-tira">
            <button type="button" className="clp-bd-chip volver" onClick={() => setDia(null)}><ChevronLeft aria-hidden />Todos los Días</button>
            {dias.map((d) => <button key={d.clave} type="button" className="clp-bd-chip" aria-pressed={d.clave === elegido.clave} onClick={() => setDia(d.clave)}>{fmtNum.format(d.fecha)} {mes(d.fecha)}</button>)}
          </div>
          <div className="clp-bd-det">
            <div className="clp-bd-tit"><b>{fmtLargo.format(elegido.fecha)}</b><span>{fmtSemana.format(elegido.fecha)} · {elegido.eventos.length} {elegido.eventos.length === 1 ? "movimiento" : "movimientos"}</span></div>
            <div className="clp-bd-lista">
              {elegido.eventos.map((e) => (
                <div key={e.id} className="clp-bd-mov">
                  <span className="clp-bd-hora clp-mono">{fmtHora.format(new Date(e.fecha))}</span>
                  <i style={{ background: COLOR_TIPO[e.tipo] }} title={ETIQUETA_TIPO[e.tipo]} />
                  <b>{e.descripcion}</b>
                  <span className="clp-bd-detalle">{e.antes || e.despues ? `${e.campo ? `${e.campo}: ` : ""}${e.antes ?? "—"} → ${e.despues ?? "—"}` : ""}</span>
                  <span className="clp-bd-u">{e.usuario}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className={`clp-bd-grid ${clase}`}>
          {dias.map((d) => {
            const conteo = TIPOS.map((t) => [t, d.eventos.filter((e) => e.tipo === t).length] as const).filter(([, k]) => k);
            const horas = d.eventos.map((e) => fmtHora.format(new Date(e.fecha)));
            return (
              <button key={d.clave} type="button" className="clp-bd" onClick={() => setDia(d.clave)}>
                <span className="clp-bd-num">{fmtNum.format(d.fecha)}</span>
                <span className="clp-bd-mes">{mes(d.fecha)} · {mayuscula(fmtSemana.format(d.fecha))}</span>
                <span className="clp-bd-n">{d.eventos.length} {d.eventos.length === 1 ? "Movimiento" : "Movimientos"}</span>
                <span className="clp-bd-h">{horas.at(-1)} – {horas[0]}</span>
                <span className="clp-bd-barra">{conteo.map(([t, k]) => <i key={t} style={{ flex: k, background: COLOR_TIPO[t] }} />)}</span>
                <span className="clp-bd-tipos">{conteo.map(([t, k]) => <span key={t}><i style={{ background: COLOR_TIPO[t] }} />{ETIQUETA_TIPO[t]} {k}</span>)}</span>
                <span className="clp-bd-ult">
                  {d.eventos.slice(0, 3).map((e) => <span key={e.id}><em className="clp-mono">{fmtHora.format(new Date(e.fecha))}</em>{e.descripcion}</span>)}
                  {d.eventos.length > 3 ? <small>+{d.eventos.length - 3} Más</small> : null}
                </span>
                <span className="clp-bd-ver">Ver el Día ›</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
