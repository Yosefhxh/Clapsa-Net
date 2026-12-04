"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { ChevronUp, GripVertical, Ship, TriangleAlert } from "@/shared/components/ui/iconos";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useSession } from "@/features/session";
import { inicialesDe } from "@/features/session/utils/perfil";
import { useAccion } from "@/shared/hooks/useAccion";
import { useAhora } from "@/shared/hooks/useAhora";
import { irANuevaOperacion } from "@/features/operaciones/utils/nuevaOperacion";
import { recordar } from "@/shared/hooks/useRecordado";
import { tonoAvatar } from "@/shared/utils/avatar";
import { formatoMoneda, tituloPalabras } from "@/shared/utils/formato";
import { COLUMNAS_TABLERO, columnaTablero } from "@/features/operaciones/domain/proceso";
import type { OperacionResumen } from "@/features/operaciones/types/vistas";
import { guardarPanelAction, restablecerPanelAction } from "../actions";
import type { MovimientoReciente } from "../dal";
import { ACOMODO_INICIAL, geometria, PANEL_RECORDADO, intercambiar, LUGARES, mostrar, NOMBRE_WIDGET, ocultar, ocultos, TAMANO_TXT, type Acomodo, type Lugar, type Tamano, type WidgetPanel } from "../panel";

const ZONA = "America/Mexico_City";
const DIA = 86_400_000;
const CURVA = "cubic-bezier(.22,1,.36,1)";
const diaMx = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: ZONA });
const horaMx = (t: number) => new Date(t).toLocaleTimeString("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const ddmm = (t: number) => new Date(t).toLocaleDateString("es-MX", { timeZone: ZONA, day: "2-digit", month: "2-digit" });
const cuando = (iso: string) => {
  const t = new Date(iso).getTime();
  return `${ddmm(t)} · ${new Date(t).toLocaleTimeString("es-MX", { timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: true })}`;
};
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);
const folioCorto = (f: string) => f.replace(/^(\w+)-\d{2,4}-/, "$1-");

interface Props {
  operaciones: OperacionResumen[];
  movimientos: MovimientoReciente[];
  acomodoGuardado: Acomodo;
  ahoraServidor: number;
}

interface Tarea { o: OperacionResumen; u: number; col: string; ctx: string; aviso: boolean }

/** Agenda de la semana: arribos (ETA), pagos de pedimento pendientes y encargos conferidos que vencen. */
type TipoEvento = "arribo" | "pago" | "encargo";
interface Evento { o: OperacionResumen; tipo: TipoEvento; ms: number; dia: string }
const EVENTO: Record<TipoEvento, { nombre: string; color: string; orden: number }> = {
  arribo: { nombre: "Arribo", color: "#2A48A6", orden: 0 },
  pago: { nombre: "Pago de pedimento", color: "#E3A23B", orden: 1 },
  encargo: { nombre: "Vence encargo", color: "#8C6FD1", orden: 2 },
};


/** Color del punto según la urgencia (como en el tablero): rojo, ámbar, azul o verde. */
const COLOR_U = (u: number) => (u === 0 ? "#E0614F" : u <= 3 ? "#E3A23B" : u === 5 ? "#2E9E7A" : "#5B86E5");

const Flecha = ({ className = "" }: { className?: string }) => <span className={`clp-hm-ir ${className}`} aria-hidden="true"><ChevronUp /></span>;

function Cab({ titulo, n, extra }: { titulo: string; n?: ReactNode; extra?: ReactNode }) {
  return <div className="clp-hm-h"><h3>{titulo}</h3>{n != null ? <span className="clp-hm-n">{n}</span> : null}<span className="flex-1" />{extra}</div>;
}

function AvatarPersona({ nombre }: { nombre: string | null }) {
  const n = nombre ?? "Sistema";
  const [fondo, color] = tonoAvatar(n);
  return <span className="clp-av" style={{ background: fondo, color }} aria-hidden="true">{inicialesDe(n)}</span>;
}

/**
 * Panel de control (Home): flujo de operaciones, qué hacer ahora, próximos 7 días, dinero en curso y
 * actividad reciente, en 5 lugares que cada usuario acomoda a su gusto («Personalizar orden»).
 */
export function PanelControl({ operaciones, movimientos, acomodoGuardado, ahoraServidor }: Props) {
  const router = useRouter();
  const ahora = useAhora(ahoraServidor);
  const { puede, user } = useSession();
  const rol = user?.tipoUsuario ?? "CONSULTA";
  const { ejecutar } = useAccion();
  const [acomodo, setAcomodo] = useState<Acomodo>(acomodoGuardado);
  const pagina = useRef<HTMLDivElement>(null);
  // El esqueleto de la próxima carga dibuja los widgets en este mismo acomodo.
  useEffect(() => { recordar(PANEL_RECORDADO, acomodo); }, [acomodo]);
  const [ordenando, setOrdenando] = useState(false);
  const [estado, setEstado] = useState("");
  const [actPag, setActPag] = useState(0);
  const guardado = useRef(JSON.stringify(acomodoGuardado));
  const raiz = useRef<HTMLDivElement>(null);
  const antes = useRef<Map<string, DOMRect> | null>(null);
  const enfocar = useRef<WidgetPanel | null>(null);
  const arrastre = useRef<{ el: HTMLElement; x: number; y: number; sobre: HTMLElement | null } | null>(null);

  /* ---------- Datos ---------- */
  const D = useMemo(() => {
    const hoy = diaMx(ahora);
    const vivas = operaciones.filter((o) => columnaTablero(o) != null);
    const abiertas = vivas.filter((o) => columnaTablero(o) !== "desaduanado");
    const porPagar = vivas.filter((o) => columnaTablero(o) === "pedimento");
    const tareas: Tarea[] = vivas.map((o) => {
      const col = columnaTablero(o);
      const falta = o.documentos.faltantes[0];
      const u = o.semaforo === "ROJO" || col === "reconocimiento" ? 0 : col === "espera" ? 1 : falta ? 2 : col === "pedimento" ? 3 : col === "desaduanado" ? 5 : 4;
      const eta = o.eta ? ` · ETA ${ddmm(new Date(o.eta).getTime())}` : "";
      return { o, u, col: COLOR_U(u), ctx: falta ? `Falta: ${falta}` : `${tituloPalabras(o.faseNombre)}${eta}`, aviso: !!falta };
    }).sort((a, b) => a.u - b.u || (a.o.eta ? new Date(a.o.eta).getTime() : Infinity) - (b.o.eta ? new Date(b.o.eta).getTime() : Infinity));
    const dias = Array.from({ length: 7 }, (_, i) => ahora + i * DIA);
    const diasClave = dias.map(diaMx);
    const arr = abiertas.filter((o) => o.eta && diaMx(new Date(o.eta).getTime()) >= hoy).sort((a, b) => new Date(a.eta!).getTime() - new Date(b.eta!).getTime());
    const enSemana = arr.filter((o) => diasClave.includes(diaMx(new Date(o.eta!).getTime())));

    // Agenda: arribos de la semana, pagos de pedimento pendientes (hoy) y encargos que vencen (uno por importador).
    const eventos: Evento[] = [];
    enSemana.forEach((o) => { const ms = new Date(o.eta!).getTime(); eventos.push({ o, tipo: "arribo", ms, dia: diaMx(ms) }); });
    porPagar.forEach((o) => eventos.push({ o, tipo: "pago", ms: ahora, dia: hoy }));
    const encargos = new Set<string>();
    vivas.forEach((o) => {
      const v = o.encargo?.conferido ? o.encargo.vence?.slice(0, 10) : null;
      const quien = o.importadorNombre ?? o.clienteNombre ?? "";
      if (!v || !diasClave.includes(v) || encargos.has(quien + v)) return;
      encargos.add(quien + v);
      eventos.push({ o, tipo: "encargo", ms: new Date(`${v}T12:00:00`).getTime(), dia: v });
    });
    eventos.sort((a, b) => a.dia.localeCompare(b.dia) || EVENTO[a.tipo].orden - EVENTO[b.tipo].orden || a.ms - b.ms);

    return { hoy, vivas, abiertas, porPagar, tareas, dias, diasClave, arr, enSemana, eventos };
  }, [operaciones, ahora]);

  /* ---------- Widgets ---------- */
  const irEstado = (id: string) => router.push(`/operaciones?estado=${id}`);
  const abrir = (o: { id: string }) => `/operaciones/${o.id}`;

  const flujo = (t: Tamano) => {
    const n = (id: string) => D.vivas.filter((o) => columnaTablero(o) === id).length;
    const tot = Math.max(1, D.vivas.length);
    const barra = (
      <div className="clp-hm-barra">
        {D.vivas.length ? COLUMNAS_TABLERO.map((c) => (n(c.id) ? <i key={c.id} style={{ flex: n(c.id), background: c.color }} title={`${c.nombre}: ${n(c.id)}`} /> : null)) : <i className="vacia" />}
      </div>
    );
    const cab = <Cab titulo="Flujo de Operaciones" n={D.vivas.length} extra={<Link href="/operaciones" className="clp-lnk-ver">Ver Operaciones</Link>} />;
    if (t === "franja") return <>{cab}<div className="clp-hm-etapas">{COLUMNAS_TABLERO.map((c, i) => (
      <button key={c.id} type="button" className={`clp-hm-et ${n(c.id) ? "" : "cero"}`} style={{ "--c": c.color } as CSSProperties} title={`Ver operaciones en «${c.nombre}»`} onClick={() => irEstado(c.id)}>
        <span className="clp-hm-et-n">{n(c.id)}</span><span className="clp-hm-et-t">{tituloPalabras(c.nombre)}</span>{i < COLUMNAS_TABLERO.length - 1 ? <i className="clp-hm-flecha" /> : null}
      </button>))}</div>{barra}</>;
    if (t === "grande") return <>{cab}<ul className="clp-hm-fl-v">{COLUMNAS_TABLERO.map((c) => { const fs = D.vivas.filter((o) => columnaTablero(o) === c.id);
      return <li key={c.id}><button type="button" className={`clp-hm-fl-r ${fs.length ? "" : "cero"}`} style={{ "--c": c.color } as CSSProperties} onClick={() => irEstado(c.id)}>
        <span className="clp-hm-fl-t"><i />{tituloPalabras(c.nombre)}</span><span className="clp-hm-fl-b"><i style={{ width: `${(fs.length / tot) * 100}%` }} /></span><b>{fs.length}</b><small className="clp-mono">{fs.slice(0, 2).map((o) => o.folio).join(" · ")}</small>
      </button></li>; })}</ul></>;
    const top = COLUMNAS_TABLERO.map((c) => ({ c, k: n(c.id) })).filter((x) => x.k).sort((a, b) => b.k - a.k).slice(0, 3);
    return <>{cab}{barra}<ul className="clp-hm-fl-m">{top.length ? top.map(({ c, k }) => (
      <li key={c.id}><button type="button" onClick={() => irEstado(c.id)}><i style={{ background: c.color }} /><span>{tituloPalabras(c.nombre)}</span><b>{k}</b></button></li>
    )) : <li className="clp-hm-vacio-s">Sin operaciones todavía.</li>}</ul></>;
  };

  const tareas = (t: Tamano) => {
    const ver = rol === "CONSULTA" || rol === "CUMPLIMIENTO";
    const cab = <Cab titulo={ver ? "Operaciones en Curso" : "Qué Hacer Ahora"} n={D.tareas.length} extra={<Link href="/operaciones" className="clp-lnk-ver">Ver Todas</Link>} />;
    if (!D.tareas.length) return <>{cab}<div className="clp-hm-vacio"><Check aria-hidden /><b>Todo al día</b><small>No hay operaciones con etapas pendientes.</small></div></>;
    const cliente = (x: Tarea) => x.o.clienteNombre ?? "Sin cliente asignado";
    const ctx = (x: Tarea) => <>{x.aviso ? <TriangleAlert aria-hidden /> : null}{x.ctx}</>;
    if (t === "franja") return <>{cab}<div className="clp-hm-tr-f">{D.tareas.slice(0, 3).map((x) => (
      <Link key={x.o.id} href={abrir(x.o)} className="clp-hm-tr-c" style={{ "--u": x.col } as CSSProperties}>
        <span className="clp-hm-tr-top"><b>{x.o.proximoPaso}</b></span><small><span className="clp-mono">{x.o.folio}</span> · {cliente(x)}</small><small className={x.aviso ? "aviso" : ""}>{ctx(x)}</small>
      </Link>))}</div></>;
    if (t === "mediano") return <>{cab}<ol className="clp-hm-tr-m">{D.tareas.slice(0, 4).map((x) => (
      <li key={x.o.id} style={{ "--u": x.col } as CSSProperties}><Link href={abrir(x.o)}><i className="clp-hm-punto" /><span className="clp-hm-tx"><b>{x.o.proximoPaso}</b><small><span className="clp-mono">{x.o.folio}</span> · {cliente(x)}</small></span>{ver ? null : <Flecha />}</Link></li>
    ))}</ol></>;
    return <>{cab}<ol className="clp-hm-lista">{D.tareas.slice(0, 5).map((x) => (
      <li key={x.o.id} style={{ "--u": x.col } as CSSProperties}>
        <Link href={abrir(x.o)} className="clp-hm-tarea"><i className="clp-hm-punto" /><Avatar texto={cliente(x)} />
          <span className="clp-hm-tx"><span className="clp-hm-l1"><b>{x.o.proximoPaso}</b></span><span className="clp-hm-l2"><span className="clp-mono">{x.o.folio}</span> · {cliente(x)}</span><span className={`clp-hm-l3 ${x.aviso ? "aviso" : ""}`}>{ctx(x)}</span></span>
          {ver ? null : <Flecha />}
        </Link>
      </li>))}</ol></>;
  };

  const semana = (t: Tamano) => {
    const k = D.eventos.length;
    const cab = <Cab titulo="Agenda de la Semana" n={k ? `${k} ${plural(k, "evento", "eventos")}` : null} />;
    const de = (clave: string) => D.eventos.filter((e) => e.dia === clave);
    const nomDia = (ms: number) => new Date(ms).toLocaleDateString("es-MX", { timeZone: ZONA, weekday: "short" }).replace(".", "").slice(0, 2);
    const numDia = (ms: number) => Number(new Date(ms).toLocaleDateString("en-US", { timeZone: ZONA, day: "numeric" }));
    const color = (e: Evento) => ({ "--c": EVENTO[e.tipo].color }) as CSSProperties;
    const ley = <div className="clp-hm-ag-ley">{(Object.keys(EVENTO) as TipoEvento[]).map((x) => <span key={x}><i style={{ background: EVENTO[x].color }} />{EVENTO[x].nombre}</span>)}</div>;
    if (t === "franja") return <>{cab}<div className="clp-hm-sem-f">{D.dias.map((ms, i) => (
      <div key={i} className={`clp-hm-sem-col ${i === 0 ? "hoy" : ""}`}><span className="clp-hm-sem-d"><small>{nomDia(ms)}</small><b>{numDia(ms)}</b></span>
        {de(D.diasClave[i]).slice(0, 2).map((e) => <Link key={`${e.tipo}-${e.o.id}`} href={abrir(e.o)} className="clp-hm-chip-op clp-hm-chip-ev" style={color(e)} title={EVENTO[e.tipo].nombre}>{folioCorto(e.o.folio)}</Link>)}
        {de(D.diasClave[i]).length ? null : <span className="clp-hm-sem-0">—</span>}
      </div>))}</div></>;
    const dias = <div className="clp-hm-dias">{D.dias.map((ms, i) => { const ev = de(D.diasClave[i]);
      return <span key={i} className={`clp-hm-dia ${i === 0 ? "hoy" : ""} ${ev.length ? "con" : ""}`}><small>{nomDia(ms)}</small><b>{numDia(ms)}</b>
        <i>{ev.slice(0, 3).map((e, j) => <span key={j} style={{ color: EVENTO[e.tipo].color }}>●</span>)}</i></span>; })}</div>;
    const lim = t === "grande" ? 5 : 3;
    const detalle = (e: Evento) => e.tipo === "arribo" ? `${e.o.clienteNombre ?? "Sin cliente asignado"} · ${e.o.aduana}`
      : e.tipo === "pago" ? (e.o.impuestos ? `Impuestos ${formatoMoneda(e.o.impuestos)}` : "Proforma por capturar")
      : e.o.importadorNombre ?? e.o.clienteNombre ?? "";
    // En tamaño mediano no cabe la leyenda: cada evento ya lleva su etiqueta de color.
    return <>{cab}{dias}{t === "grande" ? ley : null}{k ? <ul className="clp-hm-arr">{D.eventos.slice(0, lim).map((e) => {
      const dd = D.diasClave.indexOf(e.dia), hora = e.tipo === "arribo" ? horaMx(e.ms) : "00:00";
      return <li key={`${e.tipo}-${e.o.id}`}><Link href={abrir(e.o)} className="clp-hm-arr-i">
        <span className={`clp-hm-cuando ${dd === 0 ? "hoy" : ""}`}>{dd === 0 ? "Hoy" : dd === 1 ? "Mañana" : `${e.dia.slice(8, 10)}/${e.dia.slice(5, 7)}`}{hora !== "00:00" ? <small>{hora}</small> : null}</span>
        <span className="clp-hm-tx"><b><span className="clp-mono">{e.o.folio}</span> <span className="clp-hm-ag-tipo" style={color(e)}>{EVENTO[e.tipo].nombre}</span></b><small>{detalle(e)}</small></span>{e.tipo === "arribo" ? <Ship aria-hidden /> : <Flecha />}
      </Link></li>; })}</ul>
      : <div className="clp-hm-vacio clp-hm-vacio-s"><small>Nada en la agenda esta semana{D.arr.length ? <> · siguiente arribo: <b className="clp-mono">{D.arr[0].folio}</b> el {ddmm(new Date(D.arr[0].eta!).getTime())}</> : null}.</small></div>}</>;
  };

  const dinero = (t: Tamano) => {
    if (rol === "CUMPLIMIENTO") {
      const docs = D.vivas.filter((o) => o.documentos.porRevisar.length), n = docs.reduce((a, o) => a + o.documentos.porRevisar.length, 0);
      return <><Cab titulo="Documentos por Aprobar" n={n} />{docs.length ? <ul className={`clp-hm-docs ${t === "franja" ? "fila" : ""}`}>{docs.slice(0, t === "grande" ? 6 : 3).map((o) => (
        <li key={o.id}><Link href={abrir(o)}><span className="clp-mono">{o.folio}</span><small>{o.documentos.porRevisar[0]}{o.documentos.porRevisar.length > 1 ? ` y ${o.documentos.porRevisar.length - 1} más` : ""}</small></Link></li>
      ))}</ul> : <div className="clp-hm-vacio clp-hm-vacio-s"><small>✓ Sin documentos por aprobar.</small></div>}</>;
    }
    if (rol === "OPERADOR") {
      const docs = D.vivas.filter((o) => o.documentos.faltantes.length), n = docs.reduce((a, o) => a + o.documentos.faltantes.length, 0);
      return <><Cab titulo="Documentos por Revisar" n={n} />{docs.length ? <ul className={`clp-hm-docs ${t === "franja" ? "fila" : ""}`}>{docs.slice(0, t === "grande" ? 6 : 3).map((o) => (
        <li key={o.id}><Link href={abrir(o)}><span className="clp-mono">{o.folio}</span><small>{o.documentos.faltantes[0]}{o.documentos.faltantes.length > 1 ? ` y ${o.documentos.faltantes.length - 1} más` : ""}</small></Link></li>
      ))}</ul> : <div className="clp-hm-vacio clp-hm-vacio-s"><small>✓ Sin documentos pendientes.</small></div>}</>;
    }
    if (rol === "CONSULTA") {
      const por = new Map<string, number>();
      operaciones.forEach((o) => { if (o.clienteNombre) por.set(o.clienteNombre, (por.get(o.clienteNombre) ?? 0) + 1); });
      const top = [...por].sort((a, b) => b[1] - a[1]).slice(0, t === "grande" ? 6 : 3);
      return <><Cab titulo="Clientes con más Operaciones" />{top.length ? <ul className={`clp-hm-docs ${t === "franja" ? "fila" : ""}`}>{top.map(([c, n]) => (
        <li key={c}><span><Avatar texto={c} /><span className="truncate">{c}</span></span><b>{n}</b></li>
      ))}</ul> : <div className="clp-hm-vacio clp-hm-vacio-s"><small>Aún no hay operaciones.</small></div>}</>;
    }
    const pp = D.porPagar.reduce((a, o) => a + o.impuestos, 0);
    const gastos = operaciones.reduce((a, o) => a + o.pagosTerceros.total, 0), nG = operaciones.reduce((a, o) => a + o.pagosTerceros.cuantos, 0);
    const cuentas = D.vivas.filter((o) => columnaTablero(o) === "desaduanado").length;
    const filas: [ReactNode, string][] = [
      [pp ? <b className="clp-mono">{formatoMoneda(pp)}</b> : <b className="clp-hm-pend">{D.porPagar.length ? "Proforma por capturar" : "—"}</b>, `${D.porPagar.length} ${plural(D.porPagar.length, "pedimento", "pedimentos")} por pagar`],
      [<b key="g" className="clp-mono">{formatoMoneda(gastos)}</b>, `${nG} ${plural(nG, "pago", "pagos")} a terceros`],
      [<b key="c">{cuentas}</b>, `${plural(cuentas, "cuenta de gastos", "cuentas de gastos")} por emitir`],
    ];
    const cab = <Cab titulo="Dinero en Curso" />;
    if (t === "franja") return <>{cab}<div className="clp-hm-din-f">{filas.map(([v, l]) => <div key={l}>{v}<small>{l}</small></div>)}</div></>;
    const base = <div className="clp-hm-montos">{filas.map(([v, l]) => <div key={l}>{v}<small>{l}</small></div>)}</div>;
    if (t === "mediano") return <>{cab}{base}</>;
    const porOp = operaciones.filter((o) => o.pagosTerceros.total).sort((a, b) => b.pagosTerceros.total - a.pagosTerceros.total).slice(0, 4);
    return <>{cab}{base}<div className="clp-hm-din-g"><small className="clp-hm-sub">Pagos a terceros por operación</small>{porOp.length ? porOp.map((o) => (
      <Link key={o.id} href={abrir(o)}><span className="clp-mono">{o.folio}</span><i><b style={{ width: `${(o.pagosTerceros.total / porOp[0].pagosTerceros.total) * 100}%` }} /></i><span className="clp-mono">{formatoMoneda(o.pagosTerceros.total)}</span></Link>
    )) : <span className="clp-hm-vacio-s">Sin pagos registrados.</span>}</div></>;
  };

  const act = (t: Tamano) => {
    const mov = (m: MovimientoReciente) => (
      <Link key={m.id} href={`/operaciones/${m.operacionId}`} className="clp-hm-mov" title={m.usuario ?? undefined}>
        <AvatarPersona nombre={m.usuario} /><span className="clp-hm-tx"><b>{m.accion}</b><small><span className="clp-mono">{m.folio}</span> · {cuando(m.fecha)}</small></span>
      </Link>
    );
    if (!puede("bitacora.ver")) return <><Cab titulo="Actividad Reciente" /><div className="clp-hm-vacio clp-hm-vacio-s"><small>Tu rol no tiene acceso a la bitácora.</small></div></>;
    if (t === "franja") {
      const porPag = 3, pags = Math.max(1, Math.ceil(Math.min(movimientos.length, 12) / porPag)), pag = Math.min(actPag, pags - 1);
      const vis = movimientos.slice(pag * porPag, pag * porPag + porPag);
      return <div className="clp-hm-act-row"><div className="clp-hm-act-t"><h3>Actividad Reciente</h3></div>
        <div className="clp-hm-act-l">{vis.length ? vis.map(mov) : <span className="clp-hm-vacio-s">Aún no hay movimientos.</span>}</div>
        <div className="clp-hm-act-nav">
          <button type="button" className="clp-op-ir" disabled={!pag} aria-label="Anteriores" onClick={() => setActPag(pag - 1)}><span className="clp-hm-izq"><ChevronUp aria-hidden /></span></button>
          <button type="button" className="clp-op-ir" disabled={pag >= pags - 1} aria-label="Siguientes" onClick={() => setActPag(pag + 1)}><ChevronUp aria-hidden /></button>
        </div></div>;
    }
    const lista = movimientos.slice(0, t === "grande" ? 6 : 3);
    let ult = "";
    return <><Cab titulo="Actividad Reciente" />{lista.length ? <ol className="clp-hm-tl">{lista.map((m) => {
      const dia = new Date(m.fecha).toLocaleDateString("es-MX", { timeZone: ZONA, day: "2-digit", month: "short" }), sep = dia !== ult; ult = dia;
      return [sep && t === "grande" ? <li key={`d${m.id}`} className="clp-hm-tl-dia">{dia}</li> : null, <li key={m.id}>{mov(m)}</li>];
    })}</ol> : <div className="clp-hm-vacio clp-hm-vacio-s"><small>Aún no hay movimientos.</small></div>}</>;
  };

  const PINTA: Record<WidgetPanel, (t: Tamano) => ReactNode> = { flujo, tareas, semana, dinero, act };

  /* ---------- Acomodo ---------- */
  const g = geometria(acomodo);
  const lista = ocultos(acomodo);

  /** Cambia el acomodo recordando dónde estaba cada widget, para deslizarlo a su nuevo lugar. */
  const aplicar = useCallback((nuevo: Acomodo) => {
    antes.current = new Map([...(raiz.current?.querySelectorAll<HTMLElement>("[data-w]") ?? [])].map((e) => [e.dataset.w!, e.getBoundingClientRect()]));
    setAcomodo(nuevo);
  }, []);

  useLayoutEffect(() => {
    const previas = antes.current;
    antes.current = null;
    if (previas) raiz.current?.querySelectorAll<HTMLElement>("[data-w]").forEach((e) => {
      const a = previas.get(e.dataset.w!), d = e.getBoundingClientRect();
      if (!a) { e.animate([{ opacity: 0, transform: "scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: CURVA }); return; }
      if (a.left === d.left && a.top === d.top && a.width === d.width && a.height === d.height) return;
      e.animate([{ transform: `translate(${a.left - d.left}px, ${a.top - d.top}px)`, opacity: 0.6 }, { transform: "none", opacity: 1 }], { duration: 320, easing: CURVA });
    });
    if (enfocar.current) { raiz.current?.querySelector<HTMLElement>(`[data-w="${enfocar.current}"]`)?.focus(); enfocar.current = null; }
  }, [acomodo]);

  const guardar = useCallback((a: Acomodo) => {
    const txt = JSON.stringify(a);
    if (txt === guardado.current) return;
    guardado.current = txt;
    ejecutar(() => guardarPanelAction(a));
  }, [ejecutar]);

  const acomodoRef = useRef(acomodo);
  useEffect(() => { acomodoRef.current = acomodo; }, [acomodo]);

  const salir = useCallback(() => { setOrdenando(false); setEstado(""); guardar(acomodoRef.current); }, [guardar]);
  const restablecer = () => {
    aplicar({ ...ACOMODO_INICIAL });
    guardado.current = JSON.stringify(ACOMODO_INICIAL);
    setEstado("Acomodo original restablecido.");
    ejecutar(() => restablecerPanelAction());
  };

  // Esc termina; si se sale de la pantalla a medio acomodo, se guarda lo que haya.
  useEffect(() => {
    if (!ordenando) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); salir(); } };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [ordenando, salir]);
  const salirRef = useRef({ ordenando, salir });
  useEffect(() => { salirRef.current = { ordenando, salir }; }, [ordenando, salir]);
  useEffect(() => () => { if (salirRef.current.ordenando) salirRef.current.salir(); }, []);

  const cambiarLugar = (s1: Lugar, s2: Lugar) => {
    const a = acomodoRef.current, w1 = a[s1], w2 = a[s2];
    if (!w1 || !w2 || s1 === s2) return;
    aplicar(intercambiar(a, s1, s2));
    setEstado(`«${NOMBRE_WIDGET[w2]}» y «${NOMBRE_WIDGET[w1]}» cambiaron de lugar.`);
  };

  /* Arrastre: el widget sigue al cursor y, al soltarlo sobre otro, intercambian lugar. */
  const alPresionar = (e: React.PointerEvent) => {
    if (!ordenando || e.button !== 0) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-w]");
    if (!el || (e.target as HTMLElement).closest(".clp-hm-ocultar")) return;
    e.preventDefault();
    arrastre.current = { el, x: e.clientX, y: e.clientY, sobre: null };
    el.classList.add("clp-hm-arrastrando");
    const mover = (ev: PointerEvent) => {
      const a = arrastre.current;
      if (!a) return;
      a.el.style.transform = `translate(${ev.clientX - a.x}px, ${ev.clientY - a.y}px) scale(.98)`;
      a.el.style.pointerEvents = "none";
      const bajo = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-w]") ?? null;
      a.el.style.pointerEvents = "";
      raiz.current?.querySelectorAll(".clp-hm-destino").forEach((x) => x !== bajo && x.classList.remove("clp-hm-destino"));
      if (bajo && bajo !== a.el && raiz.current?.contains(bajo)) { bajo.classList.add("clp-hm-destino"); a.sobre = bajo; } else a.sobre = null;
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      const a = arrastre.current;
      arrastre.current = null;
      if (!a) return;
      a.el.classList.remove("clp-hm-arrastrando");
      raiz.current?.querySelectorAll(".clp-hm-destino").forEach((x) => x.classList.remove("clp-hm-destino"));
      if (a.sobre) { a.el.style.transform = ""; cambiarLugar(a.el.dataset.lugar as Lugar, a.sobre.dataset.lugar as Lugar); }
      else { a.el.animate([{ transform: a.el.style.transform }, { transform: "none" }], { duration: 220, easing: "ease-out" }); a.el.style.transform = ""; }
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar, { once: true });
  };

  /* Teclado: flechas para mover el widget enfocado al lugar siguiente o anterior. */
  const alTecla = (e: React.KeyboardEvent) => {
    if (!ordenando || !/^Arrow/.test(e.key)) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-w]");
    if (!el || el !== e.target) return;
    e.preventDefault();
    const vis = LUGARES.filter((s) => acomodo[s]), i = vis.indexOf(el.dataset.lugar as Lugar), j = i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1);
    if (j < 0 || j >= vis.length) return;
    enfocar.current = el.dataset.w as WidgetPanel;
    cambiarLugar(vis[i], vis[j]);
  };

  /* ---------- Encabezado ---------- */
  const semanaN = D.enSemana.length;
  const fecha = new Date(ahora).toLocaleDateString("es-MX", { timeZone: ZONA, weekday: "long", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "");
  const resumen: [number, string][] = [
    [D.abiertas.length, plural(D.abiertas.length, "operación activa", "operaciones activas")],
    [D.porPagar.length, plural(D.porPagar.length, "pedimento por pagar", "pedimentos por pagar")],
    [semanaN, plural(semanaN, "arribo esta semana", "arribos esta semana")],
  ];

  return (
    <div ref={pagina} className={`clp-home clp-hm-home ${ordenando ? "clp-hm-ordenando" : ""}`}>
      <div className="clp-page-head clp-hm-head flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="clp-page-title">Panel de Control</h1>
          <p className="clp-hm-resumen"><span className="clp-hm-fecha">{fecha}</span>{resumen.map(([n, t]) => <span key={t}><b>{n}</b> {t}</span>)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="clp-ord-estado" aria-live="polite">{estado}</span>
          {ordenando ? (
            <>
              <button type="button" className="clp-ord-btn" onClick={restablecer}>Restablecer Orden</button>
              <button type="button" className="clp-btn clp-btn-primary" onClick={salir}><GripVertical className="h-4 w-4" /> Listo</button>
            </>
          ) : (
            <>
              <button type="button" className="clp-ord-btn" onClick={() => { setOrdenando(true); setEstado("Arrastra un widget sobre otro para cambiarlos de lugar."); }}><GripVertical aria-hidden /> Personalizar Orden</button>
              {puede("operaciones.operar") ? <Link href="/operaciones?nueva=1" prefetch className="clp-btn clp-btn-primary" onClick={(e) => { e.preventDefault(); irANuevaOperacion(router.push, pagina.current); }}><Plus className="h-4 w-4" /> Nueva Operación</Link> : null}
            </>
          )}
        </div>
      </div>

      {ordenando && lista.length ? (
        <div className="clp-hm-ocultos"><span>Ocultos:</span>{lista.map((w) => (
          <button key={w} type="button" className="clp-hm-mostrar" onClick={() => { aplicar(mostrar(acomodo, w)); setEstado(`«${NOMBRE_WIDGET[w]}» visible de nuevo.`); }}><Plus aria-hidden />{NOMBRE_WIDGET[w]}</button>
        ))}</div>
      ) : null}

      <div ref={raiz} className="clp-hm" style={{ gridTemplateColumns: g.cols, gridTemplateRows: g.filas, gridTemplateAreas: g.areas }} onPointerDown={alPresionar} onKeyDown={alTecla}>
        {LUGARES.some((s) => acomodo[s]) ? LUGARES.map((s) => {
          const w = acomodo[s];
          if (!w) return null;
          const t = g.tam[s]!;
          return (
            <section key={w} className={`clp-card clp-hm-wg clp-hm-t-${t} clp-hm-w-${w}`} style={{ gridArea: s }} data-w={w} data-lugar={s} tabIndex={ordenando ? 0 : -1} aria-label={NOMBRE_WIDGET[w]} aria-roledescription={ordenando ? "widget movible" : undefined}>
              {ordenando ? (
                <div className="clp-hm-ctl">
                  <span className="clp-hm-asa"><GripVertical aria-hidden /></span><span className="clp-hm-tam">{NOMBRE_WIDGET[w]}</span><span className="clp-hm-tam-l">{TAMANO_TXT[t]}</span><span className="flex-1" />
                  <button type="button" className="clp-hm-ocultar" title={`Ocultar «${NOMBRE_WIDGET[w]}»`} aria-label={`Ocultar ${NOMBRE_WIDGET[w]}`}
                    onClick={() => { aplicar(ocultar(acomodo, w)); setEstado(`«${NOMBRE_WIDGET[w]}» oculto. Puedes mostrarlo de nuevo desde «Ocultos».`); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 4.5 10 6-.4.7-1.5 2.1-3 3.4M6.6 6.6C4.4 8 2.8 10.2 2 12c1 1.5 5 6 10 6 1.6 0 3-.4 4.3-1.1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
                  </button>
                </div>
              ) : null}
              <div className="clp-hm-cont" inert={ordenando || undefined}>{PINTA[w](t)}</div>
            </section>
          );
        }) : <div className="clp-hm-vacio" style={{ gridColumn: "1 / -1" }}><b>Todos los widgets están ocultos</b><small>Usa «Personalizar Orden» para mostrarlos de nuevo.</small></div>}
      </div>
    </div>
  );
}
