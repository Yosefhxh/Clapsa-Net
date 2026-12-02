"use client";

import { SALIDA_LISTA_MS, salirRegistro } from "@/shared/utils/viajeRegistro";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Plus, Power, Truck } from "lucide-react";
import { Building2, Clock, Download, ExternalLink, FileText, LayoutGrid, Trash2, TriangleAlert } from "@/shared/components/ui/iconos";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { Kebab, type AccionKebab } from "@/shared/components/ui/Kebab";
import { useConfirmar } from "@/shared/components/ui/Confirmar";
import { useAccion } from "@/shared/hooks/useAccion";
import { cambiarInactivaAction, eliminarOperacionAction } from "../actions/operaciones-actions";
import { VacioInicio } from "@/shared/components/ui/EstadoVacio";
import type { ClavePedimento } from "@prisma/client";
import { useSession } from "@/features/session";
import { DataTable, descargarCsv, type Columna, type FiltroRapido } from "@/shared/components/ui/DataTable";
import { formatoFecha, formatoFechaHora24, formatoMoneda, tituloPalabras } from "@/shared/utils/formato";
import { Avatar } from "@/shared/components/ui/Avatar";
import { CeldaDetalle, CeldaIdentidad, FranjaDetalle } from "@/shared/components/ui/FranjaDetalle";
import { COLUMNAS_TABLERO, columnaTablero, FASES, segmentosFase, type ColumnaTablero } from "../domain/proceso";
import { ETIQUETA_MEDIO, type OpcionCliente, type OperacionResumen } from "../types/vistas";
import { PillSituacion, Semaforo, TipoOperacionTag } from "./etiquetas";
import { esqueletoRegistroVisto, limpiarNuevaOperacion } from "../utils/nuevaOperacion";
import { RegistroOperacion } from "./RegistroOperacion";

interface Props {
  operaciones: OperacionResumen[];
  opciones: OpcionCliente[];
  aduanas: { clave: string; nombre: string }[];
  claves: ClavePedimento[];
  patente: string | null;
  siguienteFolio: string;
  /** Desde Clientes se llega con ?nueva=1&cliente=ID para abrir el registro con el cliente elegido. */
  nueva: { cliente: number | null } | null;
  /** Búsqueda con la que llega la vista (desde «Ver Todas» en la ficha de un cliente). */
  busqueda?: string;
  /** Columna del tablero con la que se abre filtrada (desde el Panel de Control). */
  estado?: string;
  conteos?: { clientes: number; proveedores: number; abiertas: number };
}

const etaCorta = (iso: string | null) => (iso ? formatoFecha(iso).slice(0, 5) : "—");

/** Alerta principal de la operación (si hay). */
function alertaDe(o: OperacionResumen): string | null {
  if (o.situacion === "En reconocimiento") return "Reconocimiento aduanero en curso";
  if (o.situacion === "Por pagar pedimento") return "Pedimento validado sin pago";
  if (o.estado === "EN_ESPERA_CLIENTE") return "El pedimento se bloquea hasta asignar cliente";
  return null;
}

function MiniFases({ o }: { o: OperacionResumen }) {
  const cerrada = o.estado === "CERRADA";
  return (
    <div className="clp-mini-fases" aria-label={`Etapa ${o.fase} de ${o.totalEtapas}`}>
      {Array.from({ length: o.totalEtapas }, (_, i) => <i key={i} className={cerrada || i < o.fase - 1 ? "ok" : i === o.fase - 1 ? "act" : ""} />)}
    </div>
  );
}


const POR_PAGINA = 6;
const COLOR_ESTADO = Object.fromEntries(COLUMNAS_TABLERO.map((c) => [c.id, c.color])) as Record<ColumnaTablero, string>;
const NOMBRE_ESTADO = Object.fromEntries(COLUMNAS_TABLERO.map((c) => [c.id, c.nombre])) as Record<ColumnaTablero, string>;

/** Más urgente primero: semáforo rojo o reconocimiento, en espera de cliente, por pagar pedimento. */
function urgencia(o: OperacionResumen): number {
  const col = columnaTablero(o);
  if (o.semaforo === "ROJO" || col === "reconocimiento") return 0;
  if (col === "espera") return 1;
  if (col === "pedimento") return 3;
  if (col === "desaduanado" || o.estado === "CERRADA") return 5;
  return 4;
}

const segmentos = segmentosFase;

/** Botón de eliminar operación: solo el administrador. */
function BotonEliminarOperacion({ o }: { o: OperacionResumen }) {
  const { user } = useSession();
  const pedirEliminar = useEliminar();
  if (user?.tipoUsuario !== "ADMIN") return null;
  return (
    <button
      type="button"
      className="clp-opc-del"
      title="Eliminar"
      aria-label={`Eliminar ${o.folio}`}
      onClick={(e) => {
        e.stopPropagation();
        pedirEliminar({
          ancla: e.currentTarget,
          titulo: `¿Eliminar ${o.folio}?`,
          texto: "Se borran sus etapas, documentos, pagos a terceros, cuenta de gastos y bitácora. No se puede deshacer.",
          accion: () => eliminarOperacionAction(o.id),
          mensaje: `${o.folio} se eliminó correctamente.`,
        });
      }}
    ><Trash2 aria-hidden /></button>
  );
}

/** Menú de 3 puntos de la tarjeta, como en Clientes y Proveedores. Solo sale con más de una acción (administradores). */
function MenuOperacion({ o }: { o: OperacionResumen }) {
  const { user } = useSession();
  const pedirEliminar = useEliminar();
  const confirmar = useConfirmar();
  const { ejecutar } = useAccion();
  if (user?.tipoUsuario !== "ADMIN") return null;
  const alternar = async () => {
    const baja = !o.inactiva;
    const ok = await confirmar({
      titulo: `¿${baja ? "Marcar inactiva" : "Reactivar"} ${o.folio}?`,
      texto: baja ? "Dejará de verse en la lista y no se podrá trabajar hasta reactivarla. La encuentras en «Inactivas»." : "Volverá a la lista y se podrá seguir trabajando.",
      ok: baja ? "Marcar inactiva" : "Reactivar",
      peligro: baja,
    });
    if (!ok) return;
    ejecutar(async () => {
      const r = await cambiarInactivaAction(o.id, baja);
      return r.ok ? { ...r, mensaje: baja ? `${o.folio} quedó inactiva.` : `${o.folio} se reactivó.` } : r;
    });
  };
  const acciones: AccionKebab[] = [
    { icono: <Power aria-hidden />, texto: o.inactiva ? "Reactivar" : "Marcar inactiva", alElegir: () => void alternar() },
    {
      icono: <Trash2 aria-hidden />, texto: "Eliminar", peligro: true, separar: true,
      alElegir: (ancla) => pedirEliminar({
        ancla,
        titulo: `¿Eliminar ${o.folio}?`,
        texto: "Se borran sus etapas, documentos, pagos a terceros, cuenta de gastos y bitácora. No se puede deshacer.",
        accion: () => eliminarOperacionAction(o.id),
        mensaje: `${o.folio} se eliminó correctamente.`,
      }),
    },
  ];
  return <span className="clp-opc-menu"><Kebab acciones={acciones} etiqueta={`Acciones de ${o.folio}`} /></span>;
}

function TarjetaOperacion({ o, n, i, nueva, abrir, menu, ahora }: { o: OperacionResumen; n: number; i: number; nueva: boolean; abrir: () => void; menu?: ReactNode; ahora: number }) {
  const col = o.inactiva ? null : columnaTablero(o);
  const segs = segmentos(o);
  const nombres = FASES[o.tipo];
  if (n === 4) return <TarjetaOperacion4 o={o} i={i} nueva={nueva} abrir={abrir} menu={menu} ahora={ahora} />;
  if (n >= 5) return <TarjetaOperacion5 o={o} i={i} nueva={nueva} abrir={abrir} menu={menu} />;
  return (
    <article
      className={`clp-opc ${nueva ? "nueva" : ""}`}
      tabIndex={0}
      role="link"
      aria-label={`${o.folio}, ${o.clienteNombre ?? "sin cliente"}, ${o.inactiva ? "Inactiva" : col ? NOMBRE_ESTADO[col] : "Cerrada"}`}
      style={{ "--c": col ? COLOR_ESTADO[col] : "#A3ADBF", "--d": `${i * 55}ms` } as React.CSSProperties}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) abrir(); }}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(); }}
    >
      <div className="clp-opc-id">
        <div className="clp-opc-h">
          <b className="clp-mono">{o.folio}</b>
          <TipoOperacionTag tipo={o.tipo} />
          <span className="clp-opc-est"><i />{(o.inactiva ? "Inactiva" : tituloPalabras(col ? NOMBRE_ESTADO[col] : "Cerrada"))}</span>
          {n === 1 ? <Link href={`/operaciones/${o.id}`} className="clp-opc-ir" title="Abrir Expediente" aria-label="Abrir Expediente"><ExternalLink aria-hidden /></Link> : null}
          {menu}
        </div>
        <div className="clp-opc-cli">
          <Avatar texto={o.clienteNombre ?? o.folio} />
          <div><b title={o.clienteNombre ?? ""}>{o.clienteNombre ?? "Sin cliente asignado"}</b><small>{o.aduana}{o.contenedores[0] ? <> · <span className="clp-mono">{o.contenedores[0]}</span></> : null}</small></div>
        </div>
      </div>
      {n <= 3 ? (
        <div className="clp-opc-datos">
          <span><small>Pedimento</small><b className="clp-mono">{o.numeroPedimento ?? "Por asignar"}</b></span>
          <span><small>Avance</small><b>{o.estado === "CERRADA" ? o.totalEtapas : o.fase} de {o.totalEtapas} etapas</b></span>
        </div>
      ) : null}
      <div className="clp-opc-av">
        <div className="clp-opc-segs">{segs.map((st, k) => <i key={k} className={st} style={{ "--k": k } as React.CSSProperties} />)}</div>
        <small><b>{o.faseNombre}</b> · {o.fase} de {o.totalEtapas}</small>
        {n <= 3 ? (
          <ol className="clp-opc-lista">
            {nombres.map((nm, k) => <li key={k} className={segs[k]} style={{ "--k": k } as React.CSSProperties}><i aria-hidden /><span>{nm}</span></li>)}
          </ol>
        ) : null}
      </div>
      <div className="clp-opc-pie">
        <Semaforo valor={o.semaforo} />
        <span className="flex-1" />
        <span className="clp-opc-fecha"><Clock aria-hidden />{o.eta ? `ETA ${etaCorta(o.eta)}` : "Sin fecha"}</span>
      </div>
    </article>
  );
}

/** 4 operaciones en pantalla: tarjeta ancha en dos columnas (avance y cifras | próximo paso y embarque). */
function TarjetaOperacion4({ o, i, nueva, abrir, menu, ahora }: { o: OperacionResumen; i: number; nueva: boolean; abrir: () => void; menu?: ReactNode; ahora: number }) {
  const col = o.inactiva ? null : columnaTablero(o);
  const segs = segmentos(o);
  const hechas = o.estado === "CERRADA" ? 8 : o.fase;
  const dias = Math.max(0, Math.floor((ahora - new Date(o.creadaEn).getTime()) / 864e5));
  const faltan = o.documentos.faltantes;
  return (
    <article
      className={`clp-opc clp-opc-4 ${nueva ? "nueva" : ""}`}
      tabIndex={0}
      role="link"
      aria-label={`${o.folio}, ${o.clienteNombre ?? "sin cliente"}, ${o.inactiva ? "Inactiva" : col ? NOMBRE_ESTADO[col] : "Cerrada"}`}
      style={{ "--c": col ? COLOR_ESTADO[col] : "#A3ADBF", "--d": `${i * 55}ms` } as React.CSSProperties}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) abrir(); }}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(); }}
    >
      <div className="clp-opc-id">
        <div className="clp-opc-h">
          <b className="clp-mono">{o.folio}</b>
          <TipoOperacionTag tipo={o.tipo} />
          <span className="clp-opc-est"><i />{(o.inactiva ? "Inactiva" : tituloPalabras(col ? NOMBRE_ESTADO[col] : "Cerrada"))}</span>
          {menu}
        </div>
        <div className="clp-opc-cli">
          <Avatar texto={o.clienteNombre ?? o.folio} />
          <div><b title={o.clienteNombre ?? ""}>{o.clienteNombre ?? "Sin cliente asignado"}</b><small>{o.aduana} · {ETIQUETA_MEDIO[o.medio]}</small></div>
        </div>
      </div>
      <div className="clp-op4-cuerpo">
        <div className="clp-op4-izq">
          <div className="clp-op4-t"><span>Avance</span><b>{hechas} de {o.totalEtapas}</b></div>
          <div className="clp-opc-segs">{segs.map((st, k) => <i key={k} className={st} style={{ "--k": k } as React.CSSProperties} />)}</div>
          <small className="clp-op4-fase">{o.faseNombre}</small>
          <div className="clp-op4-cifras">
            <span><b>{dias} {dias === 1 ? "día" : "días"}</b><small>En proceso</small></span>
            <span className={faltan.length ? "aviso" : ""}><b>{o.documentos.aprobados} de {o.documentos.requeridos}</b><small>Documentos</small></span>
            <span><b>{formatoMoneda(o.cuentaTotal)}</b><small>Cuenta de gastos</small></span>
          </div>
        </div>
        <div className="clp-op4-der">
          <div className="clp-op4-t"><span>Próximo Paso</span></div>
          <b className="clp-op4-sig">{o.proximoPaso}</b>
          {faltan.length ? <span className="clp-opc-falta"><TriangleAlert aria-hidden />Falta: {faltan[0]}</span> : null}
          <div className="clp-op4-datos">
            <span><small>Pedimento</small>{o.numeroPedimento ? <b className="clp-mono">{o.numeroPedimento}</b> : <em>Por asignar</em>}</span>
            <span><small>Contenedor</small>{o.contenedores[0] ? <b className="clp-mono">{o.contenedores[0]}</b> : <em>Sin contenedor</em>}</span>
          </div>
        </div>
      </div>
      <div className="clp-opc-pie">
        <Semaforo valor={o.semaforo} />
        <span className="clp-opc-fecha"><Clock aria-hidden />{o.eta ? `ETA ${etaCorta(o.eta)}` : "Sin fecha"}</span>
        <span className="flex-1" />
        <Link href={`/operaciones/${o.id}`} className="clp-btn clp-btn-primary clp-btn-sm clp-opf-abrir">Abrir Expediente <ExternalLink aria-hidden /></Link>
      </div>
    </article>
  );
}

/** 5 o más operaciones: una columna con avance, próximo paso y documentos; menú de 3 puntos arriba. */
function TarjetaOperacion5({ o, i, nueva, abrir, menu }: { o: OperacionResumen; i: number; nueva: boolean; abrir: () => void; menu?: ReactNode }) {
  const col = o.inactiva ? null : columnaTablero(o);
  const segs = segmentos(o);
  const faltan = o.documentos.faltantes;
  return (
    <article
      className={`clp-opc clp-opc-5 ${nueva ? "nueva" : ""}`}
      tabIndex={0}
      role="link"
      aria-label={`${o.folio}, ${o.clienteNombre ?? "sin cliente"}, ${o.inactiva ? "Inactiva" : col ? NOMBRE_ESTADO[col] : "Cerrada"}`}
      style={{ "--c": col ? COLOR_ESTADO[col] : "#A3ADBF", "--d": `${i * 55}ms` } as React.CSSProperties}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) abrir(); }}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(); }}
    >
      <div className="clp-opc-id">
        <div className="clp-opc-h">
          <b className="clp-mono">{o.folio}</b>
          <TipoOperacionTag tipo={o.tipo} />
          <span className="clp-opc-est"><i />{(o.inactiva ? "Inactiva" : tituloPalabras(col ? NOMBRE_ESTADO[col] : "Cerrada"))}</span>
          {menu}
        </div>
        <div className="clp-opc-cli">
          <Avatar texto={o.clienteNombre ?? o.folio} />
          <div><b title={o.clienteNombre ?? ""}>{o.clienteNombre ?? "Sin cliente asignado"}</b><small>{o.aduana} · {ETIQUETA_MEDIO[o.medio]}</small></div>
        </div>
      </div>
      <div className="clp-op5-bloque">
        <div className="clp-op4-t"><span>Avance</span><b>{o.estado === "CERRADA" ? o.totalEtapas : o.fase} de {o.totalEtapas}</b></div>
        <div className="clp-opc-segs">{segs.map((st, k) => <i key={k} className={st} style={{ "--k": k } as React.CSSProperties} />)}</div>
        <small className="clp-op4-fase">{o.faseNombre}</small>
      </div>
      <div className="clp-op5-bloque clp-op5-sig">
        <div className="clp-op4-t"><span>Próximo Paso</span></div>
        <b className="clp-op4-sig">{o.proximoPaso}</b>
        <div className="clp-op5-docs">
          {faltan.length ? <span className="clp-opc-falta"><TriangleAlert aria-hidden />Falta: {faltan[0]}</span> : <span className="clp-dfr-ok">✓ Documentos completos</span>}
          <small><FileText aria-hidden />{o.documentos.aprobados} de {o.documentos.requeridos} docs</small>
        </div>
      </div>
      <div className="clp-opc-pie">
        <Semaforo valor={o.semaforo} />
        <span className="clp-opc-fecha"><Clock aria-hidden />{o.eta ? `ETA ${etaCorta(o.eta)}` : "Sin fecha"}</span>
        <span className="flex-1" />
        <Link href={`/operaciones/${o.id}`} className="clp-btn clp-btn-primary clp-btn-sm clp-opf-abrir clp-op5-abrir">Abrir <ExternalLink aria-hidden /></Link>
      </div>
    </article>
  );
}

const PALETA_SERVICIOS = ["#2A48A6", "#7B9BE8", "#E0A33A", "#8C6FD1", "#4F9FC9", "#A3ADBF"];

/** Ficha completa para 1, 2 o 3 operaciones en pantalla: indicadores, etapas, embarque, próximo paso y pagos. */
function FichaOperacion({ o, n, i, ahora, abrir, menu }: { o: OperacionResumen; n: 1 | 2 | 3; i: number; ahora: number; abrir: () => void; menu?: ReactNode }) {
  const col = o.inactiva ? null : columnaTablero(o);
  const segs = segmentos(o);
  const nombres = FASES[o.tipo];
  const dias = Math.max(0, Math.floor((ahora - new Date(o.creadaEn).getTime()) / 864e5));
  const hechas = o.estado === "CERRADA" ? o.totalEtapas : segs.filter((x) => x === "ok").length;
  const pct = Math.round((hechas / o.totalEtapas) * 100);
  const faltan = o.documentos.faltantes;
  const variante = n === 1 ? "" : n === 2 ? "clp-opc-media" : "clp-opc-media clp-opc-col";
  const stat = (valor: React.ReactNode, etiqueta: string, aviso = false) => <div className={`clp-fx-stat ${aviso ? "aviso" : ""}`}><b>{valor}</b><small>{etiqueta}</small></div>;
  const fila = (etiqueta: string, valor: React.ReactNode, mono = false) => <div className="clp-fx-fila"><small>{etiqueta}</small><b className={mono ? "clp-mono" : ""}>{valor}</b></div>;
  const tenue = (t: string) => <em className="clp-fx-tenue">{t}</em>;
  const etapas = (
    <ol className="clp-opc-lista clp-opf-etapas">
      {nombres.map((nm, k) => (
        <li key={k} className={segs[k]} style={{ "--k": k } as React.CSSProperties}>
          <i aria-hidden /><span>{nm}</span><small className={segs[k] === "ok" ? "clp-mono" : ""}>{segs[k] === "ok" ? (o.finFase[k] ? etaCorta(o.finFase[k]) : "") : segs[k] === "act" ? "Actual" : ""}</small>
        </li>
      ))}
    </ol>
  );
  const siguiente = (
    <div className="clp-fx-box clp-opf-sig">
      <b>{o.proximoPaso}</b>
      {faltan.length ? faltan.slice(0, n === 1 ? 2 : 1).map((f) => <span key={f} className="clp-opc-falta"><TriangleAlert aria-hidden />Falta: {f}</span>) : <span className="clp-dfr-ok">✓ Sin documentos pendientes</span>}
    </div>
  );
  const pagos = o.pagosTerceros.cuantos ? (
    <div className="clp-fx-box clp-opf-gastos">
      <b>{o.pagosTerceros.cuantos} {o.pagosTerceros.cuantos === 1 ? "gasto" : "gastos"} · <span className="clp-mono">{formatoMoneda(o.pagosTerceros.total)}</span></b>
      {n === 1 ? <span className="clp-opf-barra">{o.pagosTerceros.porServicio.map((x, k) => <i key={x.nombre} style={{ flex: x.monto, background: PALETA_SERVICIOS[k % PALETA_SERVICIOS.length] }} title={`${x.nombre} · ${formatoMoneda(x.monto)}`} />)}</span> : null}
    </div>
  ) : <div className="clp-opf-vacio"><small>Sin gastos registrados</small></div>;
  return (
    <article
      className={`clp-opc clp-opc-full ${variante}`}
      tabIndex={0}
      style={{ "--c": col ? COLOR_ESTADO[col] : "#A3ADBF", "--d": `${i * 55}ms` } as React.CSSProperties}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("a, button")) abrir(); }}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(); }}
    >
      <div className="clp-opf-head">
        <span className="clp-opf-ico"><BriefcaseBusiness aria-hidden /></span>
        <div className="clp-opf-id">
          <div className="clp-opf-ceja">{o.tipo === "EXPO" ? "Exportación" : "Importación"} · {o.aduana}{n === 1 ? ` · ${ETIQUETA_MEDIO[o.medio]}` : ""}</div>
          <h3 className="clp-mono">{o.folio}</h3>
          <div className="clp-opf-cli"><Avatar texto={o.clienteNombre ?? o.folio} /><span>{o.clienteNombre ?? "Sin cliente asignado"}</span></div>
        </div>
        <span className="clp-opc-est"><i />{(o.inactiva ? "Inactiva" : tituloPalabras(col ? NOMBRE_ESTADO[col] : "Cerrada"))}</span>
        {menu}
      </div>
      <div className={`clp-fx-stats ${n === 1 ? "" : "s3"}`}>
        {stat(n === 1 ? <>{hechas} de {o.totalEtapas} <em>{pct} %</em></> : `${hechas} de ${o.totalEtapas}`, n === 1 ? "Avance" : `Avance · ${pct} %`)}
        {stat(`${dias} ${dias === 1 ? "día" : "días"}`, "En proceso")}
        {n === 1 ? stat(formatoMoneda(o.cuentaTotal), "Cuenta de gastos") : null}
        {stat(`${o.documentos.aprobados} de ${o.documentos.requeridos}`, "Documentos", faltan.length > 0)}
      </div>
      {n === 1 ? (
        <div className="clp-fx-cols clp-fx-3 clp-opf-cols">
          <div className="clp-fx-col">
            <section className="clp-fx-crece"><div className="clp-mm-t">Embarque</div>
              <div className="clp-fx-box">
                {fila("Pedimento", o.numeroPedimento ?? tenue("Por asignar"), !!o.numeroPedimento)}
                {fila("Contenedor", o.contenedores[0] ?? tenue("Sin contenedor"), !!o.contenedores[0])}
                {fila("Aduana", o.aduana)}
                {fila("Medio", ETIQUETA_MEDIO[o.medio])}
                {fila("ETA", o.eta ? formatoFecha(o.eta) : tenue("Sin fecha"))}
                {fila("Semáforo", <Semaforo valor={o.semaforo} />)}
              </div>
            </section>
          </div>
          <div className="clp-fx-col"><section className="clp-fx-crece"><div className="clp-mm-t">Etapas</div>{etapas}</section></div>
          <div className="clp-fx-col">
            <section><div className="clp-mm-t">Próximo Paso</div>{siguiente}</section>
            <section><div className="clp-mm-t">Pagos a Terceros</div>{pagos}</section>
            <section className="clp-fx-crece"><div className="clp-mm-t">Último Movimiento</div>
              <div className="clp-fx-box clp-opf-mov">{o.ultimoMovimiento ? <><small className="clp-mono">{formatoFechaHora24(o.ultimoMovimiento.fecha)}</small><b>{o.ultimoMovimiento.descripcion}</b><span>Referencia {o.folio} · {o.tipo === "EXPO" ? "Exportación" : "Importación"} · {o.aduana}</span></> : <small>Sin movimientos</small>}</div>
            </section>
          </div>
        </div>
      ) : n === 2 ? (
        <div className="clp-fx-cols clp-fx-2m clp-opf-cols">
          <div className="clp-fx-col"><section className="clp-fx-crece"><div className="clp-mm-t">Etapas</div>{etapas}</section></div>
          <div className="clp-fx-col">
            <section><div className="clp-mm-t">Embarque</div>
              <div className="clp-fx-box">
                {fila("Pedimento", o.numeroPedimento ?? tenue("Por asignar"), !!o.numeroPedimento)}
                {fila("Contenedor", o.contenedores[0] ?? tenue("Sin contenedor"), !!o.contenedores[0])}
                {fila("Semáforo", <Semaforo valor={o.semaforo} />)}
              </div>
            </section>
            <section className="clp-fx-crece"><div className="clp-mm-t">Próximo Paso</div>{siguiente}</section>
            <section><div className="clp-mm-t">Pagos a Terceros</div>{pagos}</section>
          </div>
        </div>
      ) : (
        <>
          <section className="clp-fx-crece clp-fx-centro"><div className="clp-mm-t">Etapas</div>{etapas}</section>
          <div className="clp-fx-abajo">
            <div className="clp-mm-t">Próximo Paso</div>
            <div className="clp-fx-ren clp-fx-ren-sig"><span><b>{o.proximoPaso}</b>{faltan.length ? <span className="clp-opc-falta"><TriangleAlert aria-hidden />Falta: {faltan[0]}</span> : null}</span></div>
            <div className="clp-fx-ren clp-fx-ren-emb"><span>{o.numeroPedimento ? <span className="clp-mono">Ped. {o.numeroPedimento}</span> : <span className="clp-fx-tenue">Ped. por asignar</span>} · {o.contenedores[0] ? <span className="clp-mono">{o.contenedores[0]}</span> : <span className="clp-fx-tenue">Sin contenedor</span>}</span></div>
          </div>
        </>
      )}
      <div className="clp-opc-pie">
        <Semaforo valor={o.semaforo} />
        <span className="flex-1" />
        <Link href={`/operaciones/${o.id}`} className="clp-btn clp-btn-primary clp-opf-abrir">Abrir Expediente <ExternalLink aria-hidden /></Link>
      </div>
    </article>
  );
}

type Modo = { tipo: "lista" } | { tipo: "saliendo"; cliente: number | null } | { tipo: "registro"; cliente: number | null };

export function OperacionesVista({ operaciones, opciones, aduanas, claves, patente, siguienteFolio, nueva, conteos, busqueda, estado }: Props) {
  const router = useRouter();
  const { puede } = useSession();
  const puedeOperar = puede("operaciones.operar");
  const [modo, setModo] = useState<Modo>(() => (nueva && puedeOperar ? { tipo: "registro", cliente: nueva.cliente } : { tipo: "lista" }));
  const [volviendo, setVolviendo] = useState(false);
  // Si se llegó con «Nueva operación» y se vio su esqueleto, el registro ya hizo la entrada; si estaba precargado, la hace aquí.
  const [sinEntrada] = useState(() => !!nueva && esqueletoRegistroVisto());
  useEffect(() => { limpiarNuevaOperacion(); }, []);
  const [resaltar, setResaltar] = useState<string | null>(null);
  /** Estado elegido en la franja de la cuadrícula y página de tarjetas. */
  const [estadoSel, setEstadoSel] = useState<ColumnaTablero | null>(() => (COLUMNAS_TABLERO.find((c) => c.id === estado)?.id ?? null));
  const [pagina, setPagina] = useState(0);
  const porPagina = usePorPagina(POR_PAGINA);
  const pantalla = usePantalla();
  // En tableta y celular, con 2 o más operaciones, tarjetas chicas: las fichas detalladas no caben a lo ancho.
  const angosta = pantalla === "tableta" || pantalla === "celular";
  /** Momento de la carga, para calcular días en proceso sin leer el reloj en cada render. */
  const [ahora] = useState(() => Date.now());

  useEffect(() => {
    if (!resaltar) return;
    const t = setTimeout(() => setResaltar(null), 2900);
    return () => clearTimeout(t);
  }, [resaltar]);

  const abrirRegistro = (cliente: number | null = null) => {
    setModo({ tipo: "saliendo", cliente });
    setTimeout(() => setModo({ tipo: "registro", cliente }), SALIDA_LISTA_MS);
  };
  const volver = (guardado?: { id: string; verResumen: boolean }) => {
    if (guardado?.verResumen) { router.push(`/operaciones/${guardado.id}`); return; }
    // Salida como en la maqueta: la barra viaja de regreso a la ficha de origen o a la nueva.
    salirRegistro(() => {
      if (nueva) router.replace("/operaciones", { scroll: false });
      setModo({ tipo: "lista" });
      setVolviendo(true);
      setTimeout(() => setVolviendo(false), 700);
      if (guardado) setResaltar(guardado.id);
    }, guardado ? "nueva" : "origen");
  };

  /** Cuadrícula de operaciones: franja de estados, orden por urgencia y fichas que cambian según cuántas hay. */
  const cuadricula = (filas: OperacionResumen[]) => {
    const total = filas.length || 1;
    const lista = filas
      .filter((o) => !estadoSel || columnaTablero(o) === estadoSel)
      .sort((a, b) => urgencia(a) - urgencia(b) || (a.eta ?? "9999").localeCompare(b.eta ?? "9999"));
    const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
    const pag = Math.min(pagina, paginas - 1);
    const visibles = lista.slice(pag * porPagina, (pag + 1) * porPagina);
    const n = visibles.length;
    const detallada = n === 1 || (n <= 3 && !angosta);
    const clase = n === 1 ? "g1" : detallada ? (n === 2 ? "g2" : "g3") : n <= 4 ? "g4" : n <= 6 ? "g6" : "gmas";
    const franja = (
      <div className="clp-opf" role="group" aria-label="Filtrar por estado">
        {COLUMNAS_TABLERO.map((col) => {
          const k = filas.filter((o) => columnaTablero(o) === col.id).length;
          return (
            <button key={col.id} type="button" className={`clp-opf-e ${k ? "" : "cero"}`} aria-pressed={estadoSel === col.id} style={{ "--c": col.color } as React.CSSProperties}
              onClick={() => { setEstadoSel(estadoSel === col.id ? null : col.id); setPagina(0); }}>
              <span className="clp-opf-t"><i />{tituloPalabras(col.nombre)}<b>{k}</b></span>
              <span className="clp-opf-b"><i style={{ width: `${(k / total) * 100}%` }} /></span>
            </button>
          );
        })}
      </div>
    );
    return (
      <div className="clp-opg-cont">
        {filas.length === 1 && !estadoSel ? null : franja}
        <div key={visibles.map((o) => o.id).join(",") + (estadoSel ?? "")} className={`clp-opg ${clase} animar`}>
          {n ? visibles.map((o, i) => detallada
            ? <FichaOperacion key={o.id} o={o} n={n as 1 | 2 | 3} i={i} ahora={ahora} abrir={() => router.push(`/operaciones/${o.id}`)} menu={<MenuOperacion o={o} />} />
            : <TarjetaOperacion key={o.id} o={o} n={n} i={i} ahora={ahora} nueva={resaltar === o.id} abrir={() => router.push(`/operaciones/${o.id}`)} menu={<MenuOperacion o={o} />} />) : (
            <div className="clp-opg-vacio"><BriefcaseBusiness aria-hidden /><b>Sin operaciones</b><small>No hay operaciones en este estado.</small></div>
          )}
        </div>
        {paginas > 1 || filas.length > 0 ? (
          <nav className="clp-alt-pag" aria-label="Paginación">
            <button type="button" className="clp-ap-btn" disabled={pag === 0} onClick={() => setPagina(pag - 1)} aria-label="Página Anterior"><span aria-hidden>‹</span></button>
            <span>Página <b>{pag + 1}</b> de <b>{paginas}</b></span>
            <button type="button" className="clp-ap-btn" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)} aria-label="Página Siguiente"><span aria-hidden>›</span></button>
          </nav>
        ) : null}
      </div>
    );
  };

  const columnas = useMemo<Columna<OperacionResumen>[]>(() => [
    { id: "folio", encabezado: "Folio", celda: (o) => <span className="clp-mono font-semibold">{o.folio}</span>, orden: (o) => o.folio, csv: (o) => o.folio },
    { id: "cliente", encabezado: "Cliente", celda: (o) => <span className={`inline-block max-w-[260px] truncate align-middle ${o.clienteNombre ? "" : "text-texto-tenue"}`}>{o.clienteNombre ?? "Sin cliente asignado"}</span>, orden: (o) => o.clienteNombre, csv: (o) => o.clienteNombre },
    { id: "situacion", encabezado: "Estatus", celda: (o) => <PillSituacion situacion={o.situacion} />, orden: (o) => o.situacion, csv: (o) => o.situacion },
    { id: "semaforo", encabezado: "Semáforo", celda: (o) => <Semaforo valor={o.semaforo} />, orden: (o) => o.semaforo, csv: (o) => o.semaforo ?? "" },
    { id: "eta", encabezado: "ETA", celda: (o) => <span className="tabular-nums">{formatoFecha(o.eta)}</span>, orden: (o) => o.eta, csv: (o) => formatoFecha(o.eta), alinear: "der" },
    {
      id: "avance", encabezado: "Avance",
      celda: (o) => <span className="clp-etapa"><span className="clp-etapa-bar"><i style={{ width: `${o.avance.porcentaje}%` }} /></span><span className="clp-etapa-pct">{o.avance.porcentaje}%</span></span>,
      orden: (o) => o.avance.porcentaje, csv: (o) => `${o.avance.porcentaje}%`,
    },
    {
      id: "expediente", encabezado: "Expediente", alinear: "der",
      celda: (o) => <span className="clp-tabla-acc"><Link href={`/operaciones/${o.id}`} className="clp-opc-ir clp-tabla-ir" title="Abrir Expediente" aria-label={`Abrir expediente ${o.folio}`}><ExternalLink aria-hidden /></Link><BotonEliminarOperacion o={o} /></span>,
    },
  ], []);

  const columnasCsv: Columna<OperacionResumen>[] = [
    ...columnas.filter((c) => c.id !== "expediente"),
    { id: "tipo", encabezado: "Tipo", celda: () => null, csv: (o) => o.tipo },
    { id: "medio", encabezado: "Medio", celda: () => null, csv: (o) => ETIQUETA_MEDIO[o.medio] },
    { id: "aduana", encabezado: "Aduana", celda: () => null, csv: (o) => o.aduana },
    { id: "pedimento", encabezado: "Pedimento", celda: () => null, csv: (o) => o.numeroPedimento },
    { id: "importador", encabezado: "Importador", celda: () => null, csv: (o) => o.importadorNombre },
    { id: "referencia", encabezado: "Referencia del cliente", celda: () => null, csv: (o) => o.folioManual },
    { id: "contenedores", encabezado: "Contenedores", celda: () => null, csv: (o) => o.contenedores.join(" · ") },
    { id: "fase", encabezado: "Fase", celda: () => null, csv: (o) => `${o.fase} · ${o.faseNombre}` },
    { id: "proximo", encabezado: "Próximo paso", celda: () => null, csv: (o) => o.proximoPaso },
    { id: "creada", encabezado: "Creada", celda: () => null, csv: (o) => formatoFecha(o.creadaEn) },
    { id: "cerrada", encabezado: "Cerrada", celda: () => null, csv: (o) => formatoFecha(o.cerradaEn) },
  ];

  const filtros = useMemo<FiltroRapido<OperacionResumen>[]>(() => [
    { id: "impo", etiqueta: "Importación", cumple: (o) => o.tipo === "IMPO" },
    { id: "expo", etiqueta: "Exportación", cumple: (o) => o.tipo === "EXPO" },
    { id: "rojo", etiqueta: "Semáforo Rojo", cumple: (o) => o.semaforo === "ROJO" && o.estado !== "CERRADA" },
    { id: "cerradas", etiqueta: "Cerradas", cumple: (o) => o.estado === "CERRADA" },
    { id: "inactivas", etiqueta: "Inactivas", cumple: (o) => o.inactiva, incluyeOcultas: true },
  ], []);

  const expandir = (o: OperacionResumen) => {
    const alerta = alertaDe(o);
    const dias = Math.max(0, Math.floor((ahora - new Date(o.creadaEn).getTime()) / 864e5));
    const pagado = o.pagado;
    return (
      <FranjaDetalle>
        <CeldaIdentidad
          titulo="Operación"
          avatar={<Avatar texto={o.clienteNombre ?? o.folio} />}
          nombre={<><span className="clp-mono">{o.folio}</span><TipoOperacionTag tipo={o.tipo} /></>}
          sub={o.clienteNombre ?? "Sin cliente asignado"}
          extra={o.clienteRfc ? <span className="clp-mono">RFC {o.clienteRfc}</span> : null}
        />
        <CeldaDetalle titulo="Avance" secundario={`${dias} ${dias === 1 ? "día" : "días"} en proceso`}>
          <div className="clp-dfr-barra-fases"><MiniFases o={o} /></div>
          <span className="clp-dfr-et"><b>{o.faseNombre}</b> · {o.fase} de {o.totalEtapas}</span>
        </CeldaDetalle>
        <CeldaDetalle titulo="Embarque" secundario={<>{o.aduana}{o.eta ? ` · ETA ${formatoFecha(o.eta)}` : ""}</>}>
          <div className="clp-dfr-kv">
            <span>Pedimento</span>{o.numeroPedimento ? <span className="clp-mono">{o.numeroPedimento}</span> : <em className="clp-dfr-et">Por asignar</em>}
            <span>Contenedor</span>{o.contenedores.length ? <span className="clp-mono">{o.contenedores[0]}{o.contenedores.length > 1 ? ` +${o.contenedores.length - 1}` : ""}</span> : <em className="clp-dfr-et">Sin contenedor</em>}
          </div>
        </CeldaDetalle>
        <CeldaDetalle titulo="Pendientes" secundario={alerta ? <span className="clp-dfr-aviso"><TriangleAlert aria-hidden />{alerta}</span> : <span className="clp-dfr-ok">✓ Sin pendientes</span>}>
          <b>{o.proximoPaso}</b>
        </CeldaDetalle>
        <CeldaDetalle titulo="Pagos" secundario={pagado ? <span className="clp-dfr-ok">✓ Pedimento pagado</span> : <span>Pedimento sin pagar</span>}>
          {o.pagosTerceros.cuantos ? (
            <>
              <b className="clp-dfr-num clp-mono">{formatoMoneda(o.pagosTerceros.total)}</b>
              <span className="clp-dfr-et">{o.pagosTerceros.cuantos} {o.pagosTerceros.cuantos === 1 ? "gasto a terceros" : "gastos a terceros"}</span>
            </>
          ) : (
            <>
              <b>Sin gastos</b>
              <span className="clp-dfr-et">a terceros todavía</span>
            </>
          )}
        </CeldaDetalle>
      </FranjaDetalle>
    );
  };

  if (modo.tipo === "registro") {
    return (
      <RegistroOperacion
        opciones={opciones}
        aduanas={aduanas}
        claves={claves}
        patente={patente}
        siguienteFolio={siguienteFolio}
        clienteInicial={modo.cliente}
        onVolver={volver}
        sinEntrada={sinEntrada}
      />
    );
  }

  return (
    <div className={`clp-cli clp-ops ${modo.tipo === "saliendo" ? "clp-rc-saliendo" : ""} ${volviendo ? "clp-rc-volviendo" : ""}`}>
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">Operaciones</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => descargarCsv("operaciones", columnasCsv, operaciones)}>
            <Download className="h-4 w-4" /> Exportar
          </button>
          {puedeOperar ? (
            <button type="button" className="clp-btn clp-btn-primary" onClick={() => abrirRegistro()}>
              <Plus className="h-4 w-4" /> Nueva Operación
            </button>
          ) : null}
        </div>
      </div>

      <DataTable
        className="clp-cli-tabla"
        filas={operaciones}
        columnas={columnas}
        idFila={(o) => o.id}
        textoBusqueda={(o) => [o.folio, o.folioManual, o.clienteNombre, o.importadorNombre, o.numeroPedimento, o.aduana, ...o.contenedores].filter(Boolean).join(" ")}
        placeholderBusqueda="Folio, cliente, pedimento o contenedor"
        busquedaInicial={busqueda}
        nombreRegistros="operaciones"
        filtros={filtros}
        etiquetaTodos="Todas"
        oculta={(o) => o.inactiva}
        ordenInicial={{ columna: "folio", dir: "desc" }}
        recordarComo="operaciones"
        vistaAlterna={{ etiqueta: "Tarjetas", icono: <LayoutGrid aria-hidden />, porPagina: 1000, paginar: false, render: cuadricula }}
        flotante
        expandir={expandir}
        vacio={
          <VacioInicio
            icono={<BriefcaseBusiness aria-hidden />}
            titulo="Aún no hay operaciones"
            texto="Abre la primera con «Nueva operación», arriba a la derecha."
            pasos={[
              { icono: <Building2 aria-hidden />, titulo: "Registra al Cliente", texto: "Con su constancia fiscal, los datos se llenan solos.", hecho: { n: conteos?.clientes ?? opciones.length, uno: "Cliente Listo", varios: "Clientes Listos" }, href: "/clientes/directo" },
              { icono: <Truck aria-hidden />, titulo: "Registra Proveedores", texto: "Con sus servicios y tarifas, para asignarlos en Pagos a terceros.", hecho: { n: conteos?.proveedores ?? 0, uno: "Proveedor", varios: "Proveedores" }, href: "/proveedores" },
              { icono: <BriefcaseBusiness aria-hidden />, titulo: "Abre la operación", texto: "Elige cliente, tipo y aduana; el pedimento se reserva solo." },
            ]}
          />
        }
      />
    </div>
  );
}
