"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, Check, Plus, Power } from "lucide-react";
import { Building2, Download, FileText, LayoutGrid, Pencil, ShieldCheck, Trash2, TriangleAlert } from "@/shared/components/ui/iconos";
import { VacioInicio } from "@/shared/components/ui/EstadoVacio";
import type { TipoCliente } from "@prisma/client";
import { useSession } from "@/features/session";
import { PillSituacion } from "@/features/operaciones/components/etiquetas";
import { SectionTabs, CLIENTES_TABS } from "@/shared/components/layout/SectionTabs";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useConfirmar } from "@/shared/components/ui/Confirmar";
import { DataTable, descargarCsv, type Columna, type FiltroRapido } from "@/shared/components/ui/DataTable";
import { Kebab, type AccionKebab } from "@/shared/components/ui/Kebab";
import { MorphModal, type DatosMorph } from "@/shared/components/ui/MorphModal";
import { Pill } from "@/shared/components/ui/Pill";
import { useAccion } from "@/shared/hooks/useAccion";
import { formatoFecha, formatoMoneda } from "@/shared/utils/formato";
import { CeldaDetalle, CeldaIdentidad, FranjaDetalle } from "@/shared/components/ui/FranjaDetalle";
import { validarRfc } from "@/shared/utils/validaciones";
import { cambiarEstadoClientes } from "../actions/clientes-actions";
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


type Modo = { tipo: "lista" } | { tipo: "saliendo"; editando: ClienteVista | null } | { tipo: "registro"; editando: ClienteVista | null };

export function ClientesVista({ tipo, clientes, forwarders, siguientesFolios, hoy, operacionesAbiertas = 0 }: Props) {
  const router = useRouter();
  const { puede } = useSession();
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
    const t = setTimeout(() => setResaltar(null), 2200);
    return () => clearTimeout(t);
  }, [resaltar]);

  // La lista sale con una transición antes de mostrar el registro.
  const abrirRegistro = useCallback((editando: ClienteVista | null) => {
    setMorph(null);
    setModo({ tipo: "saliendo", editando });
    setTimeout(() => setModo({ tipo: "registro", editando }), 300);
  }, []);
  const volver = (guardado?: { folio: string }) => {
    setModo({ tipo: "lista" });
    setVolviendo(true);
    setTimeout(() => setVolviendo(false), 700);
    if (guardado) setResaltar(guardado.folio);
  };

  const nuevaOperacion = (c: ClienteVista) => router.push(`/operaciones?nueva=1&cliente=${c.id}`);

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

  const acciones = (c: ClienteVista): AccionKebab[] => [
    ...(puedeEditar ? [{ icono: <Pencil aria-hidden />, texto: "Editar", alElegir: () => abrirRegistro(c) }] : []),
    ...(puedeOperar && activo(c) ? [{ icono: <Plus aria-hidden />, texto: "Nueva operación", alElegir: () => nuevaOperacion(c) }] : []),
    ...(puedeBaja ? [{ icono: activo(c) ? <Trash2 aria-hidden /> : <Power aria-hidden />, texto: activo(c) ? "Marcar inactivo" : "Reactivar", peligro: activo(c), alElegir: () => alternarEstado(c) }] : []),
  ];

  const botonesDetalle = (c: ClienteVista, antes?: () => void) => (
    <>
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

  const tarjetas = (filas: ClienteVista[]) => (
    <div className="clp-mgrid">
      {filas.map((c, i) => (
        <article
          key={c.id}
          className={`clp-mcard ${activo(c) ? "" : "apagada"} ${resaltar === c.folio ? "nueva" : ""}`}
          style={{ "--i": i } as React.CSSProperties}
          tabIndex={0}
          role="button"
          aria-haspopup="dialog"
          aria-label={`${c.razonSocial}, ${c.folio}`}
          onClick={(e) => setMorph({ origen: e.currentTarget, cliente: c })}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); setMorph({ origen: e.currentTarget, cliente: c }); } }}
        >
          <div className="clp-mc-top">
            <Avatar texto={c.razonSocial} />
            <span className="clp-mc-der"><PillEstado c={c} /><Kebab acciones={acciones(c)} etiqueta={`Acciones de ${c.razonSocial}`} /></span>
          </div>
          <div className="clp-mc-cuerpo">
            <h4 className="clp-mc-nom">{c.razonSocial}</h4>
            <div className="clp-mc-rfc clp-mono">{c.rfc}</div>
          </div>
          <div className="clp-mc-pie">
            <div><small>Folio</small><b className="clp-mono">{c.folio}</b></div>
            <div className="der"><small>Operaciones activas</small><b>{c.operacionesAbiertas}</b></div>
          </div>
        </article>
      ))}
    </div>
  );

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
    <div className={`clp-cli ${modo.tipo === "saliendo" ? "clp-rc-saliendo" : ""} ${volviendo ? "clp-rc-volviendo" : ""}`}>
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
        vistaAlterna={{ etiqueta: "Tarjetas", icono: <LayoutGrid aria-hidden />, porPagina: 8, render: tarjetas }}
        flotante
        expandir={expandir}
        vacio={
          <VacioInicio
            icono={<Building2 aria-hidden />}
            titulo="Aún no hay clientes"
            texto="Registra el primero con «Registrar Cliente», arriba a la derecha."
            pasos={[
              { icono: <FileText aria-hidden />, titulo: "Carga la constancia fiscal", texto: "Razón social, RFC y domicilio se llenan solos desde el PDF." },
              { icono: <ShieldCheck aria-hidden />, titulo: "Verifica padrón y encargo", texto: "Confirma el padrón de importadores y el encargo conferido." },
              { icono: <BriefcaseBusiness aria-hidden />, titulo: "Asígnalo a una operación", texto: "Ya registrado, aparece al abrir una nueva operación.", hecho: { n: operacionesAbiertas, uno: "operación abierta", varios: "operaciones abiertas" }, href: "/operaciones" },
            ]}
          />
        }
      />

      {morph ? <MorphModal key={morph.cliente.id} origen={morph.origen} datos={detalleMorph(morph.cliente)} alCerrar={() => setMorph(null)} /> : null}
    </div>
  );
}
