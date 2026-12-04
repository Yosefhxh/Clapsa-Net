"use client";

import { SALIDA_LISTA_MS, salirRegistro } from "@/shared/utils/viajeRegistro";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Check, Plus, Power } from "lucide-react";
import { Building2, Clock, Download, ExternalLink, LayoutGrid, Pencil, ShieldCheck, Trash2, TriangleAlert } from "@/shared/components/ui/iconos";
import { VacioInicio } from "@/shared/components/ui/EstadoVacio";
import { IdCard } from "@/shared/components/ui/iconos";
import type { TipoCliente } from "@prisma/client";
import { useSession } from "@/features/session";
import { PillSituacion, Semaforo, TipoOperacionTag } from "@/features/operaciones/components/etiquetas";
import { segmentosFase } from "@/features/operaciones/domain/proceso";
import type { OperacionResumen } from "@/features/operaciones/types/vistas";
import { CuadriculaFichas, Ficha, FichaCabeza, formatoFicha, FxCheck, FxDoc, FxFila, FxRen, FxResumen, FxStat, IcoCasa, type FormatoFicha } from "@/shared/components/ui/Fichas";
import { SectionTabs, CLIENTES_TABS } from "@/shared/components/layout/SectionTabs";
import { irANuevaOperacion } from "@/features/operaciones/utils/nuevaOperacion";
import { claveClientes } from "./ClientesEsqueleto";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useConfirmar } from "@/shared/components/ui/Confirmar";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { DataTable, descargarCsv, type Columna, type FiltroRapido } from "@/shared/components/ui/DataTable";
import { Kebab, type AccionKebab } from "@/shared/components/ui/Kebab";
import { MorphModal, type DatosMorph } from "@/shared/components/ui/MorphModal";
import { Pill } from "@/shared/components/ui/Pill";
import { useAccion } from "@/shared/hooks/useAccion";
import { formatoFecha, formatoMoneda } from "@/shared/utils/formato";
import { CeldaDetalle, CeldaIdentidad, FranjaDetalle } from "@/shared/components/ui/FranjaDetalle";
import { validarRfc } from "@/shared/utils/validaciones";
import { cambiarEstadoClientes, eliminarCliente } from "../actions/clientes-actions";
import type { ClienteVista } from "../dal/clientes-dal";
import { obtenerEstadoDomicilio } from "../utils/clientes-utils";
import { RegistroCliente, type ForwarderOpcion } from "./RegistroCliente";

interface Props {
  tipo: TipoCliente;
  clientes: ClienteVista[];
  forwarders: ForwarderOpcion[];
  siguientesFolios: Record<TipoCliente, string>;
  hoy: string;
  operacionesAbiertas?: number;
}

type EstadoEncargo = "vigente" | "por-vencer" | "vencido" | "sin";
const DIA = 86_400_000;

function estadoEncargo(c: ClienteVista, hoy: number): EstadoEncargo {
  if (!c.encargoConferido) return "sin";
  if (!c.fechaVigenciaEncargo) return "vigente";
  const vence = new Date(c.fechaVigenciaEncargo).getTime();
  if (vence < hoy) return "vencido";
  return vence - hoy <= 30 * DIA ? "por-vencer" : "vigente";
}

function textoEncargo(c: ClienteVista, hoy: number) {
  const e = estadoEncargo(c, hoy);
  if (e === "sin") return "Sin encargo";
  if (!c.fechaVigenciaEncargo) return "Vigente";
  return `${e === "vencido" ? "Vencido el" : e === "por-vencer" ? "Por vencer ·" : "Vigente al"} ${formatoFecha(c.fechaVigenciaEncargo)}`;
}

const persona = (rfc: string) => (validarRfc(rfc).persona === "FISICA" ? "Física" : "Moral");
const activo = (c: ClienteVista) => c.estado === "ACTIVO";
const PillEstado = ({ c }: { c: ClienteVista }) => <Pill tono={activo(c) ? "ok" : "neutro"}>{activo(c) ? "Activo" : "Inactivo"}</Pill>;
const PillPadron = ({ v }: { v: boolean | null }) => v === true ? <Pill tono="ok">Activo</Pill> : v === false ? <Pill tono="riesgo">Inactivo</Pill> : <Pill tono="neutro">Sin verificar</Pill>;

const codigoPostal = (dom: string) => /\b\d{5}\b/.exec(dom ?? "")?.[0] ?? null;
const domicilioCompleto = (dom: string) => !!dom && dom !== "No especificado" && !!codigoPostal(dom);
const etaCorta = (iso: string | null) => (iso ? formatoFecha(iso).slice(0, 5) : null);

/** Avance de una operación en 8 segmentos. */
const Segmentos = ({ o, mini }: { o: OperacionResumen; mini?: boolean }) => (
  <span className={`clp-opc-segs ${mini ? "clp-fx-mini" : ""}`}>{segmentosFase(o).map((st, k) => <i key={k} className={st} style={{ "--k": k } as React.CSSProperties} />)}</span>
);

type Modo = { tipo: "lista" } | { tipo: "saliendo"; editando: ClienteVista | null } | { tipo: "registro"; editando: ClienteVista | null };

export function ClientesVista({ tipo, clientes, forwarders, siguientesFolios, hoy, operacionesAbiertas = 0 }: Props) {
  const porPaginaFichas = usePorPagina(8);
  const pantalla = usePantalla();
  const angosta = pantalla === "tableta" || pantalla === "celular";
  const router = useRouter();
  const { puede, user } = useSession();
  const esAdmin = user?.tipoUsuario === "ADMIN";
  const pedirEliminar = useEliminar();
  const confirmar = useConfirmar();
  const { ejecutar } = useAccion();
  const [modo, setModo] = useState<Modo>({ tipo: "lista" });
  const [volviendo, setVolviendo] = useState(false);
  const [resaltar, setResaltar] = useState<string | null>(null);
  const [morph, setMorph] = useState<{ origen: HTMLElement; cliente: ClienteVista } | null>(null);
  const hoyMs = new Date(hoy).getTime();
  const directo = tipo === "DIRECTO";
  const titulo = directo ? "Clientes Directos" : "Clientes Forwarder";
  const puedeEditar = puede("catalogos.editar");
  const puedeBaja = puede("catalogos.eliminar");
  const puedeOperar = puede("operaciones.operar");

  useEffect(() => {
    if (!resaltar) return;
    const t = setTimeout(() => setResaltar(null), 2900);
    return () => clearTimeout(t);
  }, [resaltar]);

  // La lista sale con una transición antes de mostrar el registro.
  const abrirRegistro = useCallback((editando: ClienteVista | null) => {
    setMorph(null);
    setModo({ tipo: "saliendo", editando });
    setTimeout(() => setModo({ tipo: "registro", editando }), SALIDA_LISTA_MS);
  }, []);
  // Salida como en la maqueta: la barra viaja de regreso a la ficha de origen o a la nueva.
  const volver = (guardado?: { folio: string }) => salirRegistro(() => {
    setModo({ tipo: "lista" });
    setVolviendo(true);
    setTimeout(() => setVolviendo(false), 700);
    if (guardado) setResaltar(guardado.folio);
  }, guardado ? "nueva" : "origen");

  const pagina = useRef<HTMLDivElement>(null);
  const nuevaOperacion = (c: ClienteVista) => { setMorph(null); irANuevaOperacion(router.push, pagina.current, c.id); };

  const alternarEstado = async (c: ClienteVista) => {
    const baja = activo(c);
    const ok = await confirmar({
      titulo: `¿${baja ? "Marcar inactivo" : "Reactivar"} a ${c.razonSocial}?`,
      texto: baja ? "Ya no aparecerá al crear operaciones. Su historial y sus operaciones se conservan." : "Volverá a estar disponible en el sistema.",
      ok: baja ? "Marcar inactivo" : "Reactivar",
      peligro: baja,
    });
    if (!ok) return;
    ejecutar(async () => {
      const r = await cambiarEstadoClientes([c.id], baja ? "INACTIVO" : "ACTIVO");
      return r.ok ? { ...r, mensaje: baja ? `${c.razonSocial} quedó inactivo.` : `${c.razonSocial} se reactivó.` } : r;
    }, (bien) => bien && setResaltar(c.folio));
  };

  /** Solo el administrador y solo sin operaciones (con operaciones, el servidor lo rechaza: se marca inactivo). */
  const eliminar = (c: ClienteVista, ancla: HTMLElement | null, antes?: () => void) => pedirEliminar({
    ancla,
    titulo: `¿Eliminar ${c.razonSocial}?`,
    texto: "Se borra el cliente con su constancia y documentos. No se puede deshacer.",
    accion: () => eliminarCliente(c.id),
    mensaje: `${c.razonSocial} se eliminó correctamente.`,
    antes,
  });

  const acciones = (c: ClienteVista): AccionKebab[] => [
    ...(puedeEditar ? [{ icono: <Pencil aria-hidden />, texto: "Editar", alElegir: () => abrirRegistro(c) }] : []),
    ...(puedeOperar && activo(c) ? [{ icono: <Plus aria-hidden />, texto: "Nueva operación", alElegir: () => nuevaOperacion(c) }] : []),
    ...(puedeBaja ? [{ icono: <Power aria-hidden />, texto: activo(c) ? "Marcar inactivo" : "Reactivar", alElegir: () => alternarEstado(c) }] : []),
    ...(esAdmin ? [{ icono: <Trash2 aria-hidden />, texto: "Eliminar", peligro: true, separar: true, alElegir: (ancla: HTMLElement | null) => eliminar(c, ancla) }] : []),
  ];

  const botonesDetalle = (c: ClienteVista, antes?: () => void) => (
    <>
      {esAdmin ? <button type="button" className="clp-btn-eliminar" title="Eliminar cliente" aria-label={`Eliminar ${c.razonSocial}`} onClick={(e) => { e.stopPropagation(); eliminar(c, e.currentTarget, antes); }}><Trash2 aria-hidden /></button> : null}
      {puedeBaja ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => { antes?.(); alternarEstado(c); }}><Power className="h-4 w-4" />{activo(c) ? "Marcar inactivo" : "Reactivar"}</button> : null}
      {puedeEditar ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => { antes?.(); abrirRegistro(c); }}><Pencil className="h-4 w-4" />Editar</button> : null}
      {puedeOperar && activo(c) ? <button type="button" className="clp-btn clp-btn-primary clp-btn-sm" onClick={() => { antes?.(); nuevaOperacion(c); }}><Plus className="h-4 w-4" />Nueva Operación</button> : null}
    </>
  );

  const detalleMorph = (c: ClienteVista): DatosMorph => ({
    icono: <Avatar texto={c.razonSocial} />,
    eyebrow: <>Cliente {directo ? "directo" : "forwarder"} · <span className="clp-mono">{c.folio}</span></>,
    titulo: c.razonSocial,
    pills: <PillEstado c={c} />,
    cuerpo: (
      <>
        <div className="clp-mm-col">
          <section>
            <div className="clp-mm-t">Datos Fiscales</div>
            <div className="clp-mm-grid">
              <div className="clp-campo"><small>RFC</small><span className="clp-mono">{c.rfc}</span></div>
              <div className="clp-campo"><small>Persona</small>{persona(c.rfc)}</div>
              <div className="clp-campo ancho"><small>Domicilio fiscal</small>{c.domicilio}</div>
              {c.pdfConstanciaUrl ? <div className="clp-campo ancho"><small>Constancia fiscal</small><a className="clp-lnk-ver" href={c.pdfConstanciaUrl} target="_blank" rel="noreferrer">Ver PDF</a></div> : null}
            </div>
          </section>
          {directo ? (
            <section>
              <div className="clp-mm-t">Cumplimiento</div>
              <div className="clp-mm-grid">
                <div className="clp-campo"><small>Padrón de importadores</small><span><PillPadron v={c.padronImportadores} /></span></div>
                <div className="clp-campo"><small>Encargo conferido</small>{textoEncargo(c, hoyMs)}</div>
                {c.clientePadreNombre ? <div className="clp-campo ancho"><small>Forwarder que lo atiende</small>{c.clientePadreNombre}</div> : null}
              </div>
            </section>
          ) : null}
        </div>
        <div className="clp-mm-col">
          <div className="clp-mm-stats">
            <div><b>{c.operaciones}</b><small>Operaciones</small></div>
            <div><b>{c.ultimaOperacion ? formatoFecha(c.ultimaOperacion) : "—"}</b><small>Última operación</small></div>
          </div>
          <section>
            <div className="clp-mm-t">Operaciones Recientes</div>
            {c.recientes.length ? (
              <ul className="clp-mm-ops">
                {c.recientes.map((o) => <li key={o.id}><Link href={`/operaciones/${o.id}`} className="clp-mono">{o.folio}</Link><PillSituacion situacion={o.situacion} /></li>)}
              </ul>
            ) : <p className="clp-mm-vacio">Sin operaciones abiertas.</p>}
          </section>
        </div>
      </>
    ),
    acciones: (cerrar) => botonesDetalle(c, () => cerrar({ inmediato: true })),
  });


  const abrirOp = (o: OperacionResumen) => router.push(`/operaciones/${o.id}`);
  const teclaAbrir = (o: OperacionResumen) => (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirOp(o); } };

  /** Cliente sin operaciones: qué tan listo está para su primera operación y qué le falta. */
  const preparacion = (c: ClienteVista, sinCumplimiento = false) => {
    const e = estadoEncargo(c, hoyMs);
    // [requisito, cumplido, lo que dice a la derecha]
    const todos: [string, boolean, string][] = [
      ["Constancia Fiscal", !!c.pdfConstanciaUrl, c.pdfConstanciaUrl ? "Registrada" : "Falta subir la constancia"],
      directo
        ? ["Padrón de Importadores", c.padronImportadores === true, c.padronImportadores === true ? "Activo" : c.padronImportadores === false ? "Inactivo" : "Sin verificar"]
        : ["Estado", activo(c), activo(c) ? "Activo" : "Inactivo"],
      ...(directo ? [["Encargo Conferido", e === "vigente" || e === "por-vencer", e === "vigente" ? "Vigente" : e === "por-vencer" ? "Por vencer" : e === "vencido" ? "Vencido" : "Falta subir el encargo"] as [string, boolean, string]] : []),
      ["Domicilio Fiscal", domicilioCompleto(c.domicilio), domicilioCompleto(c.domicilio) ? "Completo" : "Falta completarlo"],
    ];
    // «Listo para Operar» solo si cumple todo, aunque Padrón y Encargo se muestren aparte (en «Cumplimiento»).
    const todoListo = todos.every((x) => x[1]);
    const req = todos.filter((r) => !sinCumplimiento || !["Padrón de Importadores", "Estado", "Encargo Conferido"].includes(r[0]));
    const ok = req.filter((x) => x[1]).length;
    const completo = todoListo;
    const contenido = (
      <>
        <div className="clp-fx-prep-h">
          <span className="clp-fx-prep-ico"><BriefcaseBusiness aria-hidden /></span>
          <span><b>Sin Operaciones Todavía</b><small>Folio {c.folio}</small></span>
          {completo ? <span className="clp-fx-prep-listo">Listo para Operar</span> : null}
        </div>
        <div className="clp-fx-prep-t"><span>Preparación para operar</span><b className={completo ? "" : "pen"}>{ok} de {req.length}</b></div>
        <span className={`clp-fx-prep-barra ${completo ? "" : "pen"}`}><i style={{ width: `${(ok / req.length) * 100}%` }} /></span>
        <div className="clp-fx-prep-lista">{req.map(([t, v, dice]) => <div key={t} className={`clp-fx-check clp-fx-req ${v ? "si" : "falta"}`}><i /><span>{t}</span><b>{dice}</b></div>)}</div>
        {puedeOperar && activo(c) ? <span className="clp-fx-prep-cta"><Plus aria-hidden />Registrar su Primera Operación</span> : null}
      </>
    );
    return puedeOperar && activo(c)
      ? <button type="button" className="clp-fx-prep clp-fx-prep-ir" onClick={() => nuevaOperacion(c)} title="Registrar una operación para este cliente">{contenido}</button>
      : <div className="clp-fx-prep">{contenido}</div>;
  };

  /** Operaciones recientes: la forma cambia según cuántas hay para llenar el recuadro. */
  const opsBloque = (c: ClienteVista, ops: OperacionResumen[], lista = false, sinCumplimiento = false) => {
    if (!ops.length) return preparacion(c, sinCumplimiento);
    const cab = (o: OperacionResumen) => (
      <div className="clp-fxo-h"><b className="clp-mono">{o.folio}</b><TipoOperacionTag tipo={o.tipo} /><PillSituacion situacion={o.situacion} /></div>
    );
    const av = (o: OperacionResumen) => <div className="clp-fxo-av"><Segmentos o={o} /><small><b>{o.faseNombre}</b> · {o.estado === "CERRADA" ? o.totalEtapas : o.fase} de {o.totalEtapas}</small></div>;
    if (ops.length === 1 && !lista) {
      const o = ops[0];
      return (
        <div className="clp-fxo clp-fxo-1" role="link" tabIndex={0} title="Abrir expediente" onClick={() => abrirOp(o)} onKeyDown={teclaAbrir(o)}>
          <div className="clp-fxo-arriba">
            <div className="clp-fxo-h"><b className="clp-mono">{o.folio}</b><TipoOperacionTag tipo={o.tipo} /></div>
            <small className="clp-fxo-sub">{o.aduana} · {o.contenedores[0] ? <span className="clp-mono">{o.contenedores[0]}</span> : "Sin contenedor"}</small>
            <span className="clp-fxo-etapa"><PillSituacion situacion={o.situacion} /></span>
          </div>
          <div className="clp-fxo-bloque">
            <div className="clp-fxo-t"><span>Avance</span><b>{o.estado === "CERRADA" ? o.totalEtapas : o.fase} de {o.totalEtapas}</b></div>
            <Segmentos o={o} />
            <small className="clp-fxo-fase">{o.faseNombre}</small>
          </div>
          <div className="clp-fxo-bloque">
            <div className="clp-fxo-t"><span>Próximo Paso</span></div>
            <b className="clp-fxo-sig">{o.proximoPaso}</b>
            {o.documentos.faltantes.length ? <span className="clp-opc-falta"><TriangleAlert aria-hidden />Falta: {o.documentos.faltantes[0]}</span> : null}
          </div>
          <div className="clp-fxo-pie"><Semaforo valor={o.semaforo} /><span className="clp-fxo-fecha"><Clock aria-hidden />{etaCorta(o.eta) ? `ETA ${etaCorta(o.eta)}` : "Sin fecha"}</span><span className="sp" /><span className="clp-fxo-ir"><ExternalLink aria-hidden /></span></div>
        </div>
      );
    }
    if (ops.length === 2 && !lista) {
      return <div className="clp-fxo-2">{ops.map((o) => <div key={o.id} className="clp-fxo clp-fxo-c" role="link" tabIndex={0} title="Abrir expediente" onClick={() => abrirOp(o)} onKeyDown={teclaAbrir(o)}>{cab(o)}{av(o)}</div>)}</div>;
    }
    return (
      <ul className="clp-fx-ops clp-fx-llena">
        {ops.slice(0, 5).map((o) => (
          <li key={o.id} className="abre" role="link" tabIndex={0} title="Abrir expediente" onClick={() => abrirOp(o)} onKeyDown={teclaAbrir(o)}>
            <span className="clp-mono fuerte">{o.folio}</span><Segmentos o={o} mini /><PillSituacion situacion={o.situacion} />
          </li>
        ))}
      </ul>
    );
  };

  const fichaCliente = (c: ClienteVista, formato: Exclude<FormatoFicha, "chica">) => {
    const ops = c.fichaOps;
    const e = estadoEncargo(c, hoyMs);
    const padronOk = c.padronImportadores === true;
    const encargoOk = e === "vigente" || e === "por-vencer";
    const cp = codigoPostal(c.domicilio);
    const tituloOps = (texto: string) => (
      <div className="clp-mm-t clp-fx-t-link"><span>Operaciones Recientes</span>{c.operaciones ? <Link className="clp-fx-link" href={`/operaciones?q=${encodeURIComponent(c.razonSocial)}`}>{texto} ({c.operaciones})</Link> : null}</div>
    );
    const cumplimiento = directo
      ? <>
          <FxCheck estado={padronOk ? "ok" : "pen"} texto={formato === "completa" ? "Padrón de importadores" : "Padrón"} valor={padronOk ? "Activo" : c.padronImportadores === false ? "Inactivo" : "Sin verificar"} />
          <FxCheck estado={encargoOk ? "ok" : "pen"} texto={formato === "completa" ? "Encargo conferido" : "Encargo"} valor={formato === "completa" ? textoEncargo(c, hoyMs) : e === "sin" ? "Sin encargo" : e === "vencido" ? "Vencido" : "Vigente"} />
        </>
      : <>
          <FxCheck estado={activo(c) ? "ok" : "pen"} texto="Estado" valor={activo(c) ? "Activo" : "Inactivo"} />
          {formato === "completa" ? <FxCheck estado="ok" texto="Importadores" valor="Se elige en cada operación" /> : null}
        </>;
    const doc = <FxDoc href={c.pdfConstanciaUrl} estado={c.pdfConstanciaUrl ? "Registrada · Ver Documento" : "Sin Constancia Registrada"} aviso={!c.pdfConstanciaUrl} />;
    const cabeza = (
      <FichaCabeza
        avatar={<Avatar texto={c.razonSocial} />}
        ceja={<>Cliente {directo ? "directo" : "forwarder"} · <span className="clp-mono">{c.folio}</span></>}
        titulo={c.razonSocial}
        sub={formato === "completa" ? undefined : <><span className="clp-mono">{c.rfc}</span> · {persona(c.rfc)}</>}
        pills={<PillEstado c={c} />}
      />
    );
    const stats3 = (
      <div className="clp-fx-stats s3">
        <FxStat valor={c.operaciones} etiqueta="Operaciones" />
        <FxStat valor={c.operacionesAbiertas} etiqueta="Activas" />
        <FxStat valor={formatoMoneda(c.facturado)} etiqueta="Facturado" />
      </div>
    );
    const pie = botonesDetalle(c);
    if (formato === "completa") {
      return (
        <Ficha key={c.id} formato="completa" cabeza={cabeza} pie={pie} apagada={!activo(c)}>
          <div className="clp-fx-stats">
            <FxStat valor={c.operaciones} etiqueta="Operaciones" />
            <FxStat valor={c.operacionesAbiertas} etiqueta="Activas" />
            <FxStat valor={formatoMoneda(c.facturado)} etiqueta="Facturado" />
            <FxStat valor={c.ultima ? <span className="clp-mono">{c.ultima.folio}</span> : "—"} etiqueta="Última operación" />
          </div>
          <div className="clp-fx-cols clp-fx-3">
            <div className="clp-fx-col">
              <section className="clp-fx-crece"><div className="clp-mm-t">Identificación Fiscal</div>
                <div className="clp-fx-box">
                  <FxFila etiqueta="RFC" mono>{c.rfc}</FxFila>
                  <FxFila etiqueta="Persona">{persona(c.rfc)}</FxFila>
                  <FxFila etiqueta="Domicilio fiscal">{c.domicilio || "—"}</FxFila>
                  <FxFila etiqueta="C.P.">{cp ?? "—"}</FxFila>
                </div>
              </section>
            </div>
            <div className="clp-fx-col">
              <section className="clp-fx-crece">{tituloOps("Ver Todas las Operaciones")}{opsBloque(c, ops)}</section>
            </div>
            <div className="clp-fx-col">
              {ops.length ? <section className="clp-fx-crece"><div className="clp-mm-t">Cumplimiento</div><div className="clp-fx-box">{cumplimiento}</div></section> : null}
              <section className={ops.length ? "" : "clp-fx-crece"}><div className="clp-mm-t">Constancia Fiscal</div>{doc}</section>
            </div>
          </div>
        </Ficha>
      );
    }
    if (formato === "media") {
      return (
        <Ficha key={c.id} formato="media" cabeza={cabeza} pie={pie} apagada={!activo(c)}>
          {stats3}
          <div className="clp-fx-cols clp-fx-2m">
            <div className="clp-fx-col"><section className="clp-fx-crece">{tituloOps("Ver Todas")}{opsBloque(c, ops.slice(0, 4), false, true)}</section></div>
            <div className="clp-fx-col">
              <section className="clp-fx-crece"><div className="clp-mm-t">Identificación Fiscal</div>
                <div className="clp-fx-box"><FxFila etiqueta="Domicilio">{c.domicilio || "—"}</FxFila><FxFila etiqueta="C.P.">{cp ?? "—"}</FxFila></div>
              </section>
              {/* Siempre, para que todas las fichas de 2 tengan la misma forma (la preparación ya no repite estos datos). */}
              <section><div className="clp-mm-t">Cumplimiento</div><div className="clp-fx-box">{cumplimiento}</div></section>
            </div>
          </div>
        </Ficha>
      );
    }
    // Ficha de 4 (horizontal): domicilio, cumplimiento y constancia, iguales para todos los clientes.
    const abajoHor = <>{<FxRen icono={<IcoCasa />}>{c.domicilio || "—"}</FxRen>}<section className="clp-fx-hor-cump"><div className="clp-mm-t">Cumplimiento</div><div className="clp-fx-box">{cumplimiento}</div></section>{doc}</>;
    // Ficha de 3 (columna): sin las marcas de padrón y encargo, solo domicilio y constancia.
    const abajoColumna = <>{<FxRen icono={<IcoCasa />}>{c.domicilio || "—"}</FxRen>}{doc}</>;
    if (formato === "columna") {
      return (
        <Ficha key={c.id} formato="columna" cabeza={cabeza} pie={pie} apagada={!activo(c)}>
          {stats3}
          <section className="clp-fx-crece clp-fx-centro">{tituloOps("Ver Todas")}{opsBloque(c, ops.slice(0, 4))}</section>
          <div className="clp-fx-abajo">{abajoColumna}</div>
        </Ficha>
      );
    }
    return (
      <Ficha
        key={c.id}
        formato="horizontal"
        cabeza={cabeza}
        pie={pie}
        apagada={!activo(c)}
        resumen={<FxResumen partes={[[c.operaciones, c.operaciones === 1 ? "operación" : "operaciones"], [c.operacionesAbiertas, c.operacionesAbiertas === 1 ? "activa" : "activas"], [formatoMoneda(c.facturado), "facturado"]]} />}
      >
        <div className="clp-fx-hor">
          <section className="clp-fx-crece clp-fx-centro">{tituloOps("Ver Todas")}{opsBloque(c, ops.slice(0, 3), ops.length > 1, true)}</section>
          <div className="clp-fx-abajo clp-fx-hor-der">{abajoHor}</div>
        </div>
      </Ficha>
    );
  };

  const tarjetas = (filas: ClienteVista[]) => {
    const formato = formatoFicha(filas.length, angosta);
    if (formato !== "chica") return <CuadriculaFichas n={filas.length}>{filas.map((c) => fichaCliente(c, formato))}</CuadriculaFichas>;
    return (
    <CuadriculaFichas n={filas.length} chica>
      {filas.map((c, i) => (
        <article
          key={c.id}
          className={`clp-mcard clp-mc5 ${activo(c) ? "" : "apagada"} ${resaltar === c.folio ? "nueva" : ""}`}
          style={{ "--i": i } as React.CSSProperties}
          tabIndex={0}
          role="button"
          aria-haspopup="dialog"
          aria-label={`${c.razonSocial}, ${c.folio}`}
          onClick={(e) => setMorph({ origen: e.currentTarget, cliente: c })}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); setMorph({ origen: e.currentTarget, cliente: c }); } }}
        >
          {/* 5 o más: encabezado con avatar y nombre, domicilio, última operación, cumplimiento y pie con 3 datos. */}
          <div className="clp-mc5-h">
            <Avatar texto={c.razonSocial} />
            <div className="clp-mc5-id"><h4 className="clp-mc-nom" title={c.razonSocial}>{c.razonSocial}</h4><small><span className="clp-mono">{c.rfc}</span> · {persona(c.rfc)}</small></div>
            <span className="clp-mc-der"><PillEstado c={c} /><Kebab acciones={acciones(c)} etiqueta={`Acciones de ${c.razonSocial}`} /></span>
          </div>
          <div className="clp-mc5-cuerpo">
            <div className="clp-mc5-ren" title={c.domicilio || ""}><IcoCasa /><span>{c.domicilio || "Sin domicilio"}</span></div>
            <div className="clp-mc5-bloque">
              <div className="clp-mc5-t">Última Operación</div>
              {c.fichaOps[0] ? (() => {
                const o = c.fichaOps[0];
                return (
                  <div className="clp-mc5-op" role="link" tabIndex={0} title="Abrir expediente" onClick={(e) => { e.stopPropagation(); abrirOp(o); }} onKeyDown={(e) => { e.stopPropagation(); teclaAbrir(o)(e); }}>
                    <div className="clp-mc5-op-h"><b className="clp-mono">{o.folio}</b><TipoOperacionTag tipo={o.tipo} /><PillSituacion situacion={o.situacion} /></div>
                    <div className="clp-mc5-op-av"><Segmentos o={o} /><small>{o.estado === "CERRADA" ? o.totalEtapas : o.fase} de {o.totalEtapas}</small></div>
                  </div>
                );
              })() : (
                (() => {
                  // Preparación: los mismos requisitos que las pastillas de abajo (Constancia, Padrón y Encargo, o Estado si es forwarder).
                  const e = estadoEncargo(c, hoyMs);
                  const req = directo ? [!!c.pdfConstanciaUrl, c.padronImportadores === true, e === "vigente" || e === "por-vencer"] : [!!c.pdfConstanciaUrl, activo(c)];
                  const ok = req.filter(Boolean).length;
                  const listo = ok === req.length;
                  const puedeAbrir = puedeOperar && activo(c);
                  // Como el recuadro de la operación: todo el recuadro responde al cursor y abre el registro de una operación nueva.
                  return (
                    <div
                      className={`clp-mc5-vacio clp-mc5-sinop ${puedeAbrir ? "ir" : ""}`}
                      {...(puedeAbrir ? { role: "button", tabIndex: 0, title: "Registrar una operación para este cliente", onClick: (ev: React.MouseEvent) => { ev.stopPropagation(); nuevaOperacion(c); }, onKeyDown: (ev: React.KeyboardEvent) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); nuevaOperacion(c); } } } : {})}
                    >
                      <div className="clp-mc5-op-h">
                        <span className="clp-mc5-sinop-ico"><BriefcaseBusiness aria-hidden /></span>
                        <b>Sin operaciones todavía</b>
                        {puedeAbrir ? <span className="clp-fx-link"><Plus aria-hidden />Registrar operación</span> : null}
                      </div>
                      <div className="clp-mc5-op-av">
                        <span className="clp-mc5-sinop-t">Preparación</span>
                        <span className="clp-mc5-sinop-barra"><i style={{ width: `${(ok / req.length) * 100}%` }} /></span>
                        <small>{listo ? "Listo para operar" : `${ok} de ${req.length}`}</small>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
            <div className="clp-mc5-chips">
              <span className={c.pdfConstanciaUrl ? "ok" : "pen"}>{c.pdfConstanciaUrl ? <Check aria-hidden /> : <b>!</b>}Constancia</span>
              {directo ? (
                <>
                  <span className={c.padronImportadores === true ? "ok" : "pen"}>{c.padronImportadores === true ? <Check aria-hidden /> : <b>!</b>}Padrón</span>
                  {(() => { const e = estadoEncargo(c, hoyMs); const ok = e === "vigente" || e === "por-vencer"; return <span className={ok ? "ok" : "pen"}>{ok ? <Check aria-hidden /> : <b>!</b>}Encargo</span>; })()}
                </>
              ) : <span className={activo(c) ? "ok" : "pen"}>{activo(c) ? <Check aria-hidden /> : <b>!</b>}Estado</span>}
            </div>
          </div>
          <div className="clp-mc5-pie">
            <div><small>Folio</small><b className="clp-mono">{c.folio}</b></div>
            <div><small>Operaciones</small><b>{c.operaciones ? `${c.operacionesAbiertas} ${c.operacionesAbiertas === 1 ? "activa" : "activas"} de ${c.operaciones}` : "0"}</b></div>
            <div><small>Facturado</small><b>{formatoMoneda(c.facturado)}</b></div>
          </div>
        </article>
      ))}
    </CuadriculaFichas>
    );
  };

  const columnas = useMemo<Columna<ClienteVista>[]>(() => [
    { id: "folio", encabezado: "Folio", celda: (c) => <span className="clp-mono font-semibold">{c.folio}</span>, orden: (c) => c.folio, csv: (c) => c.folio },
    { id: "razon", encabezado: "Razón social", celda: (c) => <span className="inline-block max-w-[300px] truncate align-middle font-semibold">{c.razonSocial}</span>, orden: (c) => c.razonSocial, csv: (c) => c.razonSocial },
    { id: "rfc", encabezado: "RFC", celda: (c) => <span className="clp-mono">{c.rfc}</span>, orden: (c) => c.rfc, csv: (c) => c.rfc },
    { id: "ops", encabezado: "Operaciones", celda: (c) => c.operaciones, orden: (c) => c.operaciones, csv: (c) => c.operaciones, alinear: "der" },
    { id: "estado", encabezado: "Estado", celda: (c) => <PillEstado c={c} />, orden: (c) => c.estado, csv: (c) => (activo(c) ? "Activo" : "Inactivo") },
  ], []);

  // Exportar incluye todos los datos del cliente, no solo las columnas visibles.
  const columnasCsv: Columna<ClienteVista>[] = [
    ...columnas,
    { id: "persona", encabezado: "Persona", celda: () => null, csv: (c) => persona(c.rfc) },
    { id: "domicilio", encabezado: "Domicilio", celda: () => null, csv: (c) => c.domicilio },
    { id: "entidad", encabezado: "Estado (entidad)", celda: () => null, csv: (c) => obtenerEstadoDomicilio(c.domicilio) },
    ...(directo ? [
      { id: "padron", encabezado: "Padrón de importadores", celda: () => null, csv: (c: ClienteVista) => (c.padronImportadores == null ? "Sin verificar" : c.padronImportadores ? "Activo" : "Inactivo") },
      { id: "encargo", encabezado: "Encargo conferido", celda: () => null, csv: (c: ClienteVista) => textoEncargo(c, hoyMs) },
    ] : []),
    { id: "abiertas", encabezado: "Operaciones abiertas", celda: () => null, csv: (c) => c.operacionesAbiertas },
    { id: "ultima", encabezado: "Última operación", celda: () => null, csv: (c) => formatoFecha(c.ultimaOperacion) },
  ];

  const filtros = useMemo<FiltroRapido<ClienteVista>[]>(() => [
    { id: "activos", etiqueta: "Activos", cumple: activo },
    { id: "inactivos", etiqueta: "Inactivos", cumple: (c) => !activo(c) },
  ], []);

  const expandir = (c: ClienteVista) => {
    const dom = c.domicilio ?? "";
    const coma = dom.indexOf(",");
    const calle = coma > 0 ? dom.slice(0, coma) : dom || "—";
    const resto = coma > 0 ? dom.slice(coma + 1).trim() : "";
    const e = estadoEncargo(c, hoyMs);
    const padronOk = c.padronImportadores === true;
    const encargoOk = e === "vigente" || e === "por-vencer";
    const Chk = ({ ok, texto }: { ok: boolean; texto: string }) => (
      <span className={`clp-dfr-chk ${ok ? "" : "pen"}`}>{ok ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}<span>{texto}</span></span>
    );
    return (
      <FranjaDetalle>
        <CeldaIdentidad
          titulo="Cliente"
          avatar={<Avatar texto={c.razonSocial} />}
          nombre={c.razonSocial}
          sub={<><span className="clp-mono">RFC {c.rfc}</span> · {persona(c.rfc)}</>}
          extra={<span className="clp-mono">{c.folio}</span>}
        />
        <CeldaDetalle titulo="Domicilio Fiscal" secundario={resto || null}>
          <b>{calle}</b>
        </CeldaDetalle>
        <CeldaDetalle titulo="Cumplimiento">
          {directo ? (
            <>
              <Chk ok={padronOk} texto={padronOk ? "Padrón activo" : c.padronImportadores === false ? "Padrón inactivo" : "Padrón sin verificar"} />
              <Chk ok={encargoOk} texto={e === "sin" ? "Sin encargo" : `Encargo ${textoEncargo(c, hoyMs).toLowerCase()}`} />
            </>
          ) : (
            <>
              <Chk ok={activo(c)} texto={activo(c) ? "Estado activo" : "Estado inactivo"} />
              <span className="clp-dfr-et">Importadores: se eligen en cada operación</span>
            </>
          )}
        </CeldaDetalle>
        <CeldaDetalle
          titulo="Actividad"
          secundario={c.ultima ? <><span className="clp-mono">{c.ultima.folio}</span> <PillSituacion situacion={c.ultima.situacion} /></> : puedeOperar && activo(c) ? <button type="button" className="clp-link" onClick={() => nuevaOperacion(c)}><Plus aria-hidden className="h-3.5 w-3.5" />Registrar su primera operación</button> : null}
        >
          {c.operaciones ? (
            <div className="clp-dfr-fila"><b>{c.operaciones} {c.operaciones === 1 ? "operación" : "operaciones"}</b><span className="clp-dfr-et">· {c.operacionesAbiertas} {c.operacionesAbiertas === 1 ? "activa" : "activas"}</span></div>
          ) : <b>Sin operaciones</b>}
        </CeldaDetalle>
        <CeldaDetalle titulo="Facturado" secundario={c.operaciones ? `en ${c.operaciones} ${c.operaciones === 1 ? "operación" : "operaciones"}` : "Sin operaciones todavía"}>
          <b className="clp-dfr-num clp-mono">{formatoMoneda(c.facturado)}</b>
        </CeldaDetalle>
      </FranjaDetalle>
    );
  };

  const marcarInactivos = async (seleccion: ClienteVista[], limpiar: () => void) => {
    const ids = seleccion.filter(activo).map((c) => c.id);
    if (!ids.length) return;
    const ok = await confirmar({
      titulo: `¿Marcar inactivos ${ids.length} cliente${ids.length === 1 ? "" : "s"}?`,
      texto: "Ya no aparecerán al crear operaciones. Su historial y sus operaciones se conservan.",
      ok: "Marcar inactivos",
      peligro: true,
    });
    if (!ok) return;
    ejecutar(async () => {
      const r = await cambiarEstadoClientes(ids, "INACTIVO");
      return r.ok ? { ...r, mensaje: `${r.data.cambiados} cliente${r.data.cambiados === 1 ? "" : "s"} quedaron inactivos.` } : r;
    }, (bien) => bien && limpiar());
  };

  if (modo.tipo === "registro") {
    return (
      <RegistroCliente
        key={modo.editando?.id ?? "nuevo"}
        tipoInicial={tipo}
        editando={modo.editando}
        forwarders={forwarders}
        siguientesFolios={siguientesFolios}
        onVolver={volver}
      />
    );
  }

  return (
    <div ref={pagina} className={`clp-cli ${modo.tipo === "saliendo" ? "clp-rc-saliendo" : ""} ${volviendo ? "clp-rc-volviendo" : ""}`}>
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">{titulo}</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => descargarCsv(directo ? "clientes-directos" : "clientes-forwarder", columnasCsv, clientes)}>
            <Download className="h-4 w-4" /> Exportar
          </button>
          {puedeEditar ? (
            <button type="button" className="clp-btn clp-btn-primary" onClick={() => abrirRegistro(null)}>
              <Plus className="h-4 w-4" /> Registrar Cliente
            </button>
          ) : null}
        </div>
      </div>
      <SectionTabs label="Clientes" tabs={CLIENTES_TABS} />

      <DataTable
        className="clp-cli-tabla"
        filas={clientes}
        columnas={columnas}
        idFila={(c) => c.id}
        textoBusqueda={(c) => `${c.folio} ${c.razonSocial} ${c.rfc} ${c.domicilio}`}
        placeholderBusqueda="Folio, razón social, RFC o domicilio"
        nombreRegistros="clientes"
        filtros={filtros}
        ordenInicial={{ columna: "folio", dir: "asc" }}
        seleccionable={puedeBaja}
        accionesLote={puedeBaja ? (sel, limpiar) => sel.some(activo) ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => marcarInactivos(sel, limpiar)}>Marcar Inactivos</button> : null : undefined}
        recordarComo={claveClientes(tipo)}
        vistaAlterna={{ etiqueta: "Tarjetas", icono: <LayoutGrid aria-hidden />, porPagina: porPaginaFichas, render: tarjetas }}
        flotante
        expandir={expandir}
        vacio={
          <VacioInicio
            icono={<Building2 aria-hidden />}
            titulo="Aún no hay clientes"
            texto="Registra el primero con «Registrar cliente», arriba a la derecha."
            pasos={[
              { icono: <IdCard aria-hidden />, titulo: "Carga la constancia fiscal", texto: "Razón social, RFC y domicilio se llenan solos desde el PDF." },
              { icono: <ShieldCheck aria-hidden />, titulo: "Verifica padrón y encargo", texto: "Confirma el padrón de importadores y el encargo conferido." },
              { icono: <BriefcaseBusiness aria-hidden />, titulo: "Asígnalo a una Operación", texto: "Ya registrado, aparece al abrir una nueva operación.", hecho: { n: operacionesAbiertas, uno: "operación abierta", varios: "operaciones abiertas" }, href: "/operaciones" },
            ]}
          />
        }
      />

      {morph ? <MorphModal key={morph.cliente.id} origen={morph.origen} datos={detalleMorph(morph.cliente)} alCerrar={() => setMorph(null)} /> : null}
    </div>
  );
}
