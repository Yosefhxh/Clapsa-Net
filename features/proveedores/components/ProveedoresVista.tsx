"use client";

import { SALIDA_LISTA_MS, salirRegistro } from "@/shared/utils/viajeRegistro";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BriefcaseBusiness, Check, MapPin, Plus, Power, Truck } from "lucide-react";
import { Download, ExternalLink, FileText, LayoutGrid, Mail, Pencil, Phone, Trash2 } from "@/shared/components/ui/iconos";
import { VacioInicio } from "@/shared/components/ui/EstadoVacio";
import { IdCard } from "@/shared/components/ui/iconos";
import type { TipoProveedor } from "@prisma/client";
import { useSession } from "@/features/session";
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
import { CuadriculaFichas, Ficha, FichaCabeza, formatoFicha, FxDoc, FxFila, FxRen, FxResumen, FxStat, type FormatoFicha } from "@/shared/components/ui/Fichas";
import { cambiarEstadoProveedores, eliminarProveedorAction } from "../actions/proveedores";
import type { ProveedorVista } from "../dal/proveedores-dal";
import { CLASE_TIPO_PROVEEDOR, ETIQUETA_TIPO_PROVEEDOR } from "../types";
import { RegistroProveedor } from "./RegistroProveedor";

interface Props {
  proveedores: ProveedorVista[];
  aduanas: string[];
  operacionesAbiertas?: number;
}

const activo = (p: ProveedorVista) => p.estado === "ACTIVO";
const persona = (rfc: string) => (validarRfc(rfc).persona === "FISICA" ? "Física" : "Moral");
const tarifaDesde = (p: ProveedorVista) => {
  const t = p.servicios.map((s) => s.tarifa).filter((x): x is number => x != null);
  return t.length ? Math.min(...t) : null;
};
const textoAduanas = (p: ProveedorVista) => (p.aduanas.length ? p.aduanas.join(", ") : "Todas");
const codigoPostal = (dir: string) => /\b\d{5}\b/.exec(dir ?? "")?.[0] ?? null;
const telefonoFmt = (t: string) => (t ?? "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

/** Ícono y color de cada servicio según su nombre (marítimo, aéreo, terrestre, almacén, normativa u otros). */
const SICO: Record<string, { color: string; trazo: React.ReactNode }> = {
  barco: { color: "#2A48A6", trazo: <><path d="M3 17c2 2 4 2 6 0s4-2 6 0 4 2 6 0" /><path d="M5 14l-1-5h16l-1 5" /><path d="M12 4v5" /><path d="M8 9V6h8v3" /></> },
  avion: { color: "#4F9FC9", trazo: <path d="M10 3.5a2 2 0 0 1 4 0V9l7 4v2l-7-2v4l2 2v1.5l-4-1-4 1V19l2-2v-4l-7 2v-2l7-4z" /> },
  camion: { color: "#E0A33A", trazo: <><path d="M3 6h11v10H3z" /><path d="M14 9h4l3 3v4h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></> },
  almacen: { color: "#8C6FD1", trazo: <><path d="M3 10 12 4l9 6v10H3z" /><path d="M7 20v-6h10v6" /><path d="M7 17h10" /></> },
  escudo: { color: "#2E9E7A", trazo: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></> },
  doc: { color: "#7B8BA8", trazo: <><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h6" /></> },
};
function IcoServicio({ nombre }: { nombre: string }) {
  const t = nombre.toLowerCase();
  const k = /mar[ií]timo|naviera/.test(t) ? "barco" : /a[ée]reo/.test(t) ? "avion" : /f\.?t\.?|flete|intermodal|nacional|transporte/.test(t) ? "camion" : /almac|maniobra/.test(t) ? "almacen" : /uva|norma/.test(t) ? "escudo" : "doc";
  const { color, trazo } = SICO[k];
  return <span className="clp-fxs-ico" style={{ "--sc": color } as React.CSSProperties}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{trazo}</svg></span>;
}

/** Servicios y tarifas como mini tarjetas: 1 grande, 2 apiladas y 3 o más en lista. */
function Servicios({ p }: { p: ProveedorVista }) {
  const serv = p.servicios;
  if (!serv.length) return <div className="clp-fx-vacio clp-fx-llena"><b>Sin servicios</b><small>No aparece al asignar proveedor en una operación.</small></div>;
  const tarifas = serv.map((s) => s.tarifa).filter((x): x is number => x != null);
  const minT = tarifas.length ? Math.min(...tarifas) : null;
  const uso = (n: string) => { const u = p.usoPorServicio[n]; return u ? `Usado en ${u.operaciones} ${u.operaciones === 1 ? "operación" : "operaciones"}` : "Sin uso todavía"; };
  const precio = (t: number | null) => (t != null ? formatoMoneda(t) : "Sin tarifa");
  const n = serv.length;
  if (n >= 3) {
    return (
      <ul className="clp-fxs-lista">
        {serv.map((s, i) => (
          <li key={s.servicio} style={{ "--k": i } as React.CSSProperties}>
            <IcoServicio nombre={s.nombre} />
            <span className="clp-fxs-ln"><b>{s.nombre}</b><small>{uso(s.nombre)}</small></span>
            <span className="clp-fxs-lt"><b className="clp-mono">{precio(s.tarifa)}</b>{s.tarifa != null && s.tarifa === minT ? <em>Tarifa desde</em> : null}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className={`clp-fxs ${n === 1 ? "s1" : "s2"}`}>
      {serv.map((s, i) => {
        const u = p.usoPorServicio[s.nombre];
        if (n === 1) {
          return (
            <div key={s.servicio} className="clp-fxs-t" style={{ "--k": i } as React.CSSProperties}>
              <div className="clp-fxs-cab"><IcoServicio nombre={s.nombre} /><b>{s.nombre}</b></div>
              <div className="clp-fxs-precio"><b className="clp-mono">{precio(s.tarifa)}</b><small>tarifa por servicio</small></div>
              <div className="clp-fxs-datos">
                <span><b>{u?.operaciones ?? 0}</b><small>Operaciones</small></span>
                <span><b className="clp-mono">{formatoMoneda(u?.total ?? 0)}</b><small>Total pagado</small></span>
                <span><b>{u?.ultimo ? formatoFecha(u.ultimo) : "—"}</b><small>Último uso</small></span>
              </div>
            </div>
          );
        }
        return (
          <div key={s.servicio} className="clp-fxs-t" style={{ "--k": i } as React.CSSProperties}>
            <IcoServicio nombre={s.nombre} />
            <div className="clp-fxs-txt"><b>{s.nombre}</b><small>{uso(s.nombre)}{u ? ` · ${formatoMoneda(u.total)}` : ""}</small></div>
            <div className="clp-fxs-tar"><b className="clp-mono">{precio(s.tarifa)}</b>{s.tarifa != null && s.tarifa === minT ? <em>Tarifa desde</em> : null}</div>
          </div>
        );
      })}
    </div>
  );
}

export const Categoria = ({ tipo }: { tipo: TipoProveedor }) => <span className={`clp-cat clp-cat-${CLASE_TIPO_PROVEEDOR[tipo]}`}>{ETIQUETA_TIPO_PROVEEDOR[tipo]}</span>;
const PillEstado = ({ p }: { p: ProveedorVista }) => <Pill tono={activo(p) ? "ok" : "neutro"}>{activo(p) ? "Activo" : "Inactivo"}</Pill>;


type Modo = { tipo: "lista" } | { tipo: "saliendo"; editando: ProveedorVista | null } | { tipo: "registro"; editando: ProveedorVista | null; n: number };

export function ProveedoresVista({ proveedores, aduanas, operacionesAbiertas = 0 }: Props) {
  const porPaginaFichas = usePorPagina(8);
  const pantalla = usePantalla();
  const angosta = pantalla === "tableta" || pantalla === "celular";
  const { puede, user } = useSession();
  const esAdmin = user?.tipoUsuario === "ADMIN";
  const pedirEliminar = useEliminar();
  const confirmar = useConfirmar();
  const { ejecutar } = useAccion();
  const [modo, setModo] = useState<Modo>({ tipo: "lista" });
  const [volviendo, setVolviendo] = useState(false);
  const [resaltar, setResaltar] = useState<number | null>(null);
  const [morph, setMorph] = useState<{ origen: HTMLElement; proveedor: ProveedorVista; doc?: boolean } | null>(null);
  const puedeEditar = puede("catalogos.editar");
  const puedeBaja = puede("catalogos.eliminar");

  useEffect(() => {
    if (resaltar == null) return;
    const t = setTimeout(() => setResaltar(null), 2900);
    return () => clearTimeout(t);
  }, [resaltar]);

  // La lista sale con una transición antes de mostrar el registro.
  const abrirRegistro = useCallback((editando: ProveedorVista | null) => {
    setMorph(null);
    setModo({ tipo: "saliendo", editando });
    setTimeout(() => setModo({ tipo: "registro", editando, n: 0 }), SALIDA_LISTA_MS);
  }, []);
  const volver = (guardado?: { id: number; otro: boolean }) => {
    if (guardado?.otro) { setModo((m) => ({ tipo: "registro", editando: null, n: (m.tipo === "registro" ? m.n : 0) + 1 })); return; }
    // Salida como en la maqueta: la barra viaja de regreso a la ficha de origen o a la nueva.
    salirRegistro(() => {
      setModo({ tipo: "lista" });
      setVolviendo(true);
      setTimeout(() => setVolviendo(false), 700);
      if (guardado) setResaltar(guardado.id);
    }, guardado ? "nueva" : "origen");
  };

  // La constancia crece desde la tarjeta o la fila del proveedor.
  const verConstancia = (p: ProveedorVista, origen?: HTMLElement | null) => {
    const el = origen ?? document.querySelector<HTMLElement>(`[data-proveedor="${p.id}"]`);
    if (el) setMorph({ origen: el, proveedor: p, doc: true });
    else if (p.pdfConstanciaUrl) window.open(p.pdfConstanciaUrl, "_blank", "noreferrer");
  };

  const alternarEstado = async (p: ProveedorVista) => {
    const baja = activo(p);
    const ok = await confirmar({
      titulo: `¿${baja ? "Dar de baja" : "Reactivar"} a ${p.razonSocial}?`,
      texto: baja ? "Quedará inactivo: ya no aparecerá al asignar proveedor. Su historial en operaciones se conserva." : "Volverá a estar disponible en el sistema.",
      ok: baja ? "Dar de baja" : "Reactivar",
      peligro: baja,
    });
    if (!ok) return;
    ejecutar(async () => {
      const r = await cambiarEstadoProveedores([p.id], baja ? "INACTIVO" : "ACTIVO");
      return r.ok ? { ...r, mensaje: baja ? `${p.razonSocial} quedó inactivo.` : `${p.razonSocial} se reactivó.` } : r;
    }, (bien) => bien && setResaltar(p.id));
  };

  /** Solo el administrador. Sus pagos a terceros se borran con él. */
  const eliminar = (p: ProveedorVista, ancla: HTMLElement | null, antes?: () => void) => pedirEliminar({
    ancla,
    titulo: `¿Eliminar ${p.razonSocial}?`,
    texto: "Se borra el proveedor con sus servicios, tarifas, constancia y pagos a terceros registrados. No se puede deshacer.",
    accion: () => eliminarProveedorAction(p.id),
    mensaje: `${p.razonSocial} se eliminó correctamente.`,
    antes,
  });

  const acciones = (p: ProveedorVista): AccionKebab[] => [
    ...(puedeEditar ? [{ icono: <Pencil aria-hidden />, texto: "Editar", alElegir: () => abrirRegistro(p) }] : []),
    ...(p.pdfConstanciaUrl ? [{ icono: <Download aria-hidden />, texto: "Constancia fiscal", alElegir: () => verConstancia(p) }] : []),
    ...(puedeBaja ? [{ icono: <Power aria-hidden />, texto: activo(p) ? "Dar de baja" : "Reactivar", alElegir: () => alternarEstado(p) }] : []),
    ...(esAdmin ? [{ icono: <Trash2 aria-hidden />, texto: "Eliminar", peligro: true, separar: true, alElegir: (ancla: HTMLElement | null) => eliminar(p, ancla) }] : []),
  ];

  // La constancia ya se ve en la ficha («Constancia Fiscal») y en el menú de 3 puntos: no lleva botón aquí.
  const botonEliminar = (p: ProveedorVista, antes?: () => void) => (esAdmin
    ? <button type="button" className="clp-btn-eliminar" title="Eliminar proveedor" aria-label={`Eliminar ${p.razonSocial}`} onClick={(e) => { e.stopPropagation(); eliminar(p, e.currentTarget, antes); }}><Trash2 aria-hidden /></button>
    : null);
  const botonEditar = (p: ProveedorVista, antes?: () => void, pequenos?: boolean) => (puedeEditar
    ? <button type="button" className={`clp-btn clp-btn-primary ${pequenos ? "clp-btn-sm" : ""}`} onClick={() => { antes?.(); abrirRegistro(p); }}><Pencil className="h-4 w-4" />Editar</button>
    : null);
  const botonEstado = (p: ProveedorVista, antes?: () => void, pequenos?: boolean) => (puedeBaja
    ? <button type="button" className={`clp-btn clp-btn-secondary ${pequenos ? "clp-btn-sm" : ""}`} onClick={() => { antes?.(); alternarEstado(p); }}><Power className="h-4 w-4" />{activo(p) ? "Dar de baja" : "Reactivar"}</button>
    : null);
  const botonesDetalle = (p: ProveedorVista, antes?: () => void, pequenos?: boolean) => <>{botonEliminar(p, antes)}{botonEstado(p, antes, pequenos)}{botonEditar(p, antes, pequenos)}</>;

  const detalleMorph = (p: ProveedorVista): DatosMorph => ({
    icono: <Avatar texto={p.razonSocial} />,
    eyebrow: `Proveedor · ${ETIQUETA_TIPO_PROVEEDOR[p.tipoProveedor]}`,
    titulo: p.razonSocial,
    pills: <PillEstado p={p} />,
    cuerpo: (
      <>
        <div className="clp-mm-col">
          <section>
            <div className="clp-mm-t">Datos Fiscales</div>
            <div className="clp-mm-grid">
              <div className="clp-campo"><small>RFC</small><span className="clp-mono">{p.rfc}</span></div>
              <div className="clp-campo"><small>Alta</small>{formatoFecha(p.fechaAlta)}{p.fuenteAlta === "CONSTANCIA" ? " · desde constancia" : ""}</div>
              <div className="clp-campo ancho"><small>Dirección</small>{p.direccion}</div>
              <div className="clp-campo ancho"><small>Aduanas donde opera</small>{textoAduanas(p)}</div>
              <div className="clp-campo"><small>Correo</small><span className="truncate">{p.correo}</span></div>
              <div className="clp-campo"><small>Teléfono</small><span className="clp-mono">{p.telefono}</span></div>
            </div>
          </section>
        </div>
        <div className="clp-mm-col">
          <div className="clp-mm-stats">
            <div><b>{p.serviciosEsteAnio}</b><small>Servicios este año</small></div>
            <div><b>{p.operacionesActivas}</b><small>En operaciones abiertas</small></div>
          </div>
          <section>
            <div className="clp-mm-t">Servicios y Tarifas</div>
            {p.servicios.length ? (
              <ul className="clp-mm-ops">
                {p.servicios.map((s) => <li key={s.servicio}><span>{s.nombre}</span><span className="clp-mono fuerte">{s.tarifa != null ? formatoMoneda(s.tarifa) : "Sin tarifa"}</span></li>)}
              </ul>
            ) : <p className="clp-mm-vacio">Sin servicios: no aparece al asignar proveedor.</p>}
          </section>
        </div>
      </>
    ),
    acciones: (cerrar) => botonesDetalle(p, () => cerrar({ inmediato: true })),
  });

  const constanciaMorph = (p: ProveedorVista): DatosMorph => ({
    clase: "clp-morph-doc",
    ancho: 760,
    icono: <span className="clp-av clp-mm-doc-ico"><FileText aria-hidden /></span>,
    eyebrow: `Constancia de situación fiscal · ${p.razonSocial}`,
    titulo: `CSF_${p.rfc}.pdf`,
    cuerpo: <div className="clp-mm-doc clp-mm-doc-pdf"><iframe src={p.pdfConstanciaUrl ?? undefined} title={`Constancia de situación fiscal de ${p.razonSocial}`} /></div>,
    acciones: (cerrar) => (
      <>
        <a className="clp-btn clp-btn-secondary" href={p.pdfConstanciaUrl ?? undefined} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />Abrir PDF</a>
        <button type="button" className="clp-btn clp-btn-primary" onClick={() => cerrar()}>Cerrar</button>
      </>
    ),
  });

  const abrirDetalle = (el: HTMLElement, p: ProveedorVista) => setMorph({ origen: el, proveedor: p });


  const fichaProveedor = (p: ProveedorVista, formato: Exclude<FormatoFicha, "chica">) => {
    const desde = tarifaDesde(p);
    const correo = <FxRen icono={<Mail aria-hidden />}><b>{p.correo || "—"}</b></FxRen>;
    const tel = <FxRen icono={<Phone aria-hidden />}><b className="clp-mono">{telefonoFmt(p.telefono) || "—"}</b></FxRen>;
    const chips = <div className="clp-fx-chips">{(p.aduanas.length ? p.aduanas : ["Todas las aduanas"]).map((a) => <span key={a}>{a}</span>)}</div>;
    const doc = <FxDoc href={p.pdfConstanciaUrl} estado={p.pdfConstanciaUrl ? "Registrada · Ver Documento" : "Sin Constancia Registrada"} aviso={!p.pdfConstanciaUrl} alAbrir={(el) => verConstancia(p, el.closest("article"))} />;
    const cabeza = (
      <FichaCabeza
        avatar={<Avatar texto={p.razonSocial} />}
        ceja={`Proveedor · ${ETIQUETA_TIPO_PROVEEDOR[p.tipoProveedor]}`}
        titulo={p.razonSocial}
        sub={formato === "completa" ? undefined : <span className="clp-mono">{p.rfc}</span>}
        pills={formato === "completa" ? <PillEstado p={p} /> : <Categoria tipo={p.tipoProveedor} />}
      />
    );
    const stats3 = (
      <div className="clp-fx-stats s3">
        <FxStat valor={p.servicios.length} etiqueta="Servicios" />
        <FxStat valor={desde != null ? formatoMoneda(desde) : "—"} etiqueta="Tarifa desde" />
        <FxStat valor={formatoMoneda(p.uso.pagado)} etiqueta="Total pagado" />
      </div>
    );
    // En la ficha horizontal (4 en pantalla) el bote va abajo a la izquierda, antes de las operaciones.
    const pie = formato === "horizontal" ? <>{botonEstado(p, undefined, true)}{botonEditar(p, undefined, true)}</> : botonesDetalle(p, undefined, formato !== "completa");
    const props = { cabeza, pie, apagada: !activo(p), className: `clp-mp-full` };
    if (formato === "completa") {
      return (
        <Ficha key={p.id} {...props} formato="completa">
          <div className="clp-fx-stats">
            <FxStat valor={p.servicios.length} etiqueta="Servicios" />
            <FxStat valor={desde != null ? formatoMoneda(desde) : "—"} etiqueta="Tarifa desde" />
            <FxStat valor={p.uso.operaciones} etiqueta="Operaciones" />
            <FxStat valor={formatoMoneda(p.uso.pagado)} etiqueta="Total pagado" />
          </div>
          <div className="clp-fx-cols clp-fx-3">
            <div className="clp-fx-col">
              <section className="clp-fx-crece"><div className="clp-mm-t">Identificación Fiscal</div>
                <div className="clp-fx-box">
                  <FxFila etiqueta="RFC" mono>{p.rfc}</FxFila>
                  <FxFila etiqueta="Persona">{persona(p.rfc)}</FxFila>
                  <FxFila etiqueta="Domicilio">{p.direccion || "—"}</FxFila>
                  <FxFila etiqueta="C.P.">{codigoPostal(p.direccion) ?? "—"}</FxFila>
                  <FxFila etiqueta="Alta">{formatoFecha(p.fechaAlta)}</FxFila>
                </div>
              </section>
            </div>
            <div className="clp-fx-col"><section className="clp-fx-crece"><div className="clp-mm-t">Servicios y Tarifas</div><Servicios p={p} /></section></div>
            <div className="clp-fx-col">
              <section><div className="clp-mm-t">Contacto</div>
                <div className="clp-fx-box clp-fx-contacto">
                  <div className="clp-fx-ct"><Mail aria-hidden /><b>{p.correo || "—"}</b></div>
                  <div className="clp-fx-ct"><Phone aria-hidden /><b className="clp-mono">{telefonoFmt(p.telefono) || "—"}</b></div>
                </div>
              </section>
              <section className="clp-fx-crece"><div className="clp-mm-t">Cobertura</div>{chips}</section>
              <section><div className="clp-mm-t">Constancia Fiscal</div>{doc}</section>
            </div>
          </div>
        </Ficha>
      );
    }
    if (formato === "media") {
      return (
        <Ficha key={p.id} {...props} formato="media">
          {stats3}
          <div className="clp-fx-cols clp-fx-2m">
            <div className="clp-fx-col"><section className="clp-fx-crece"><div className="clp-mm-t">Servicios y Tarifas</div><Servicios p={p} /></section></div>
            <div className="clp-fx-col">
              <section className="clp-fx-crece"><div className="clp-mm-t">Contacto</div>
                <div className="clp-fx-box clp-fx-contacto">
                  <div className="clp-fx-ct"><Mail aria-hidden /><b>{p.correo || "—"}</b></div>
                  <div className="clp-fx-ct"><Phone aria-hidden /><b className="clp-mono">{telefonoFmt(p.telefono) || "—"}</b></div>
                </div>
              </section>
              <section><div className="clp-mm-t">Cobertura</div>{chips}</section>
              <section><div className="clp-mm-t">Constancia Fiscal</div>{doc}</section>
            </div>
          </div>
        </Ficha>
      );
    }
    if (formato === "columna") {
      return (
        <Ficha key={p.id} {...props} formato="columna">
          {stats3}
          <section className="clp-fx-crece clp-fx-centro"><div className="clp-mm-t">Servicios y Tarifas</div><Servicios p={p} /></section>
          <div className="clp-fx-abajo">{correo}{tel}{chips}{doc}</div>
        </Ficha>
      );
    }
    const primeros = { ...p, servicios: p.servicios.slice(0, 3) };
    return (
      <Ficha
        key={p.id}
        {...props}
        formato="horizontal"
        resumen={<>{botonEliminar(p)}<FxResumen partes={[[p.uso.operaciones, p.uso.operaciones === 1 ? "operación" : "operaciones"]]} /></>}
      >
        <div className="clp-fx-hor">
          <section className="clp-fx-crece clp-fx-centro"><div className="clp-mm-t">Servicios y Tarifas</div><Servicios p={primeros} />{p.servicios.length > 3 ? <small className="clp-fx-hor-mas">+{p.servicios.length - 3} más</small> : null}</section>
          <div className="clp-fx-abajo clp-fx-hor-der">{correo}{tel}{chips}{doc}</div>
        </div>
      </Ficha>
    );
  };

  const tarjetas = (filas: ProveedorVista[]) => {
    const formato = formatoFicha(filas.length, angosta);
    if (formato !== "chica") return <CuadriculaFichas n={filas.length}>{filas.map((p) => fichaProveedor(p, formato))}</CuadriculaFichas>;
    return (
    <CuadriculaFichas n={filas.length} chica>
      {filas.map((p, i) => {
        const desde = tarifaDesde(p);
        return (
          <article
            key={p.id}
            data-proveedor={p.id}
            className={`clp-mcard clp-mp-card clp-mc5 ${activo(p) ? "" : "apagada"} ${resaltar === p.id ? "nueva" : ""}`}
            style={{ "--i": i } as React.CSSProperties}
            tabIndex={0}
            role="button"
            aria-haspopup="dialog"
            aria-label={`${p.razonSocial}, ${ETIQUETA_TIPO_PROVEEDOR[p.tipoProveedor]}`}
            onClick={(e) => abrirDetalle(e.currentTarget, p)}
            onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); abrirDetalle(e.currentTarget, p); } }}
          >
            {/* 5 o más: encabezado con avatar y nombre, contacto, servicios con tarifa, constancia y cobertura, pie con 3 datos. */}
            <div className="clp-mc5-h">
              <Avatar texto={p.razonSocial} />
              <div className="clp-mc5-id"><h4 className="clp-mc-nom" title={p.razonSocial}>{p.razonSocial}</h4><small><span className="clp-mono">{p.rfc}</span> · {persona(p.rfc)}</small></div>
              <span className="clp-mc-der">
                {activo(p) ? null : <Pill tono="neutro">Inactivo</Pill>}
                <Categoria tipo={p.tipoProveedor} />
                <Kebab acciones={acciones(p)} etiqueta={`Acciones de ${p.razonSocial}`} />
              </span>
            </div>
            <div className="clp-mc5-cuerpo">
              <div className="clp-mc5-contacto">
                <div className="clp-mc5-ren" title={p.correo || ""}><Mail aria-hidden /><span>{p.correo || <em>Sin correo</em>}</span></div>
                <div className="clp-mc5-ren"><Phone aria-hidden /><span className="clp-mono">{telefonoFmt(p.telefono) || <em>Sin teléfono</em>}</span></div>
              </div>
              <div className="clp-mc5-bloque">
                <div className="clp-mc5-t">Servicios y Tarifas</div>
                {p.servicios.length ? (
                  <div className="clp-mc5-serv">
                    {p.servicios.slice(0, 2).map((s) => <div key={s.servicio}><span>{s.nombre}</span><b className="clp-mono">{s.tarifa != null ? formatoMoneda(s.tarifa) : "—"}</b></div>)}
                    {p.servicios.length > 2 ? <small>+{p.servicios.length - 2} {p.servicios.length - 2 === 1 ? "servicio más" : "servicios más"}</small> : null}
                  </div>
                ) : <div className="clp-mc5-vacio"><span>Sin servicios registrados</span></div>}
              </div>
              <div className="clp-mc5-chips">
                <span className={p.pdfConstanciaUrl ? "ok" : "pen"}>{p.pdfConstanciaUrl ? <Check aria-hidden /> : <b>!</b>}Constancia</span>
                <span className="neu"><MapPin aria-hidden />{p.aduanas.length ? <>{p.aduanas[0]}{p.aduanas.length > 1 ? <em>+{p.aduanas.length - 1}</em> : null}</> : "Todas las aduanas"}</span>
              </div>
            </div>
            <div className="clp-mc5-pie">
              <div><small>Tarifa desde</small><b className="clp-mono">{desde != null ? formatoMoneda(desde) : "—"}</b></div>
              <div><small>Operaciones</small><b>{p.uso.operaciones}</b></div>
              <div><small>Total pagado</small><b>{formatoMoneda(p.uso.pagado)}</b></div>
            </div>
          </article>
        );
      })}
    </CuadriculaFichas>
    );
  };

  const columnas = useMemo<Columna<ProveedorVista>[]>(() => [
    { id: "razon", encabezado: "Razón social", celda: (p) => <span className="inline-block max-w-[280px] truncate align-middle font-semibold">{p.razonSocial}</span>, orden: (p) => p.razonSocial, csv: (p) => p.razonSocial },
    { id: "tipo", encabezado: "Tipo", celda: (p) => <Categoria tipo={p.tipoProveedor} />, orden: (p) => p.tipoProveedor, csv: (p) => ETIQUETA_TIPO_PROVEEDOR[p.tipoProveedor] },
    { id: "servicios", encabezado: "Servicios", celda: (p) => <span className="inline-block max-w-[230px] truncate align-middle text-texto-tenue">{p.servicios.map((s) => s.nombre).join(" · ") || "Sin servicios"}</span>, csv: (p) => p.servicios.map((s) => s.nombre).join(" · ") },
    { id: "aduanas", encabezado: "Aduanas", celda: (p) => <span className="text-texto-tenue">{textoAduanas(p)}</span>, csv: textoAduanas },
    { id: "fecha", encabezado: "Alta", celda: (p) => formatoFecha(p.fechaAlta), orden: (p) => p.fechaAlta, csv: (p) => formatoFecha(p.fechaAlta), alinear: "der" },
  ], []);

  // Exportar incluye todos los datos del proveedor, no solo las columnas visibles.
  const columnasCsv: Columna<ProveedorVista>[] = [
    ...columnas,
    { id: "rfc", encabezado: "RFC", celda: () => null, csv: (p) => p.rfc },
    { id: "persona", encabezado: "Persona", celda: () => null, csv: (p) => persona(p.rfc) },
    { id: "correo", encabezado: "Correo", celda: () => null, csv: (p) => p.correo },
    { id: "telefono", encabezado: "Teléfono", celda: () => null, csv: (p) => p.telefono },
    { id: "direccion", encabezado: "Dirección", celda: () => null, csv: (p) => p.direccion },
    { id: "tarifas", encabezado: "Tarifas", celda: () => null, csv: (p) => p.servicios.map((s) => `${s.nombre}: ${s.tarifa != null ? s.tarifa.toFixed(2) : "sin tarifa"}`).join(" · ") },
    { id: "estado", encabezado: "Estado", celda: () => null, csv: (p) => (activo(p) ? "Activo" : "Inactivo") },
    { id: "abiertas", encabezado: "En operaciones abiertas", celda: () => null, csv: (p) => p.operacionesActivas },
    { id: "anio", encabezado: "Servicios este año", celda: () => null, csv: (p) => p.serviciosEsteAnio },
  ];

  const filtros = useMemo<FiltroRapido<ProveedorVista>[]>(() => [
    { id: "LOGISTICA", etiqueta: "Logística", cumple: (p) => p.tipoProveedor === "LOGISTICA" },
    { id: "ADUANAL", etiqueta: "Aduanal", cumple: (p) => p.tipoProveedor === "ADUANAL" },
    { id: "GENERALES", etiqueta: "Generales", cumple: (p) => p.tipoProveedor === "GENERALES" },
    { id: "inactivos", etiqueta: "Inactivos", cumple: (p) => !activo(p) },
  ], []);

  const expandir = (p: ProveedorVista) => {
    const tarifas = p.servicios.map((x) => x.tarifa).filter((t): t is number => t != null);
    const desde = tarifas.length ? Math.min(...tarifas) : null;
    const tel = (p.telefono ?? "").replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
    return (
      <FranjaDetalle>
        <CeldaIdentidad
          titulo="Proveedor"
          avatar={<Avatar texto={p.razonSocial} />}
          nombre={p.razonSocial}
          sub={<span className="clp-mono">RFC {p.rfc}</span>}
          extra={<Categoria tipo={p.tipoProveedor} />}
        />
        <CeldaDetalle titulo="Servicios y Tarifas" secundario={p.servicios.length > 3 ? `+${p.servicios.length - 3} más` : null}>
          {p.servicios.length ? (
            <div className="clp-dfr-lista">
              {p.servicios.slice(0, 3).map((x) => <div key={x.servicio}><span>{x.nombre}</span><b className="clp-mono">{x.tarifa != null ? formatoMoneda(x.tarifa) : "Sin tarifa"}</b></div>)}
            </div>
          ) : <span className="clp-dfr-et">Sin servicios: no aparece al asignar proveedor</span>}
        </CeldaDetalle>
        <CeldaDetalle titulo="Contacto y Cobertura" secundario={<span className="clp-dfr-chips">{(p.aduanas.length ? p.aduanas : ["Todas las aduanas"]).map((a) => <span key={a}>{a}</span>)}</span>}>
          <div className="clp-dfr-ren"><Mail aria-hidden /><span>{p.correo || "—"}</span></div>
          <div className="clp-dfr-ren"><Phone aria-hidden /><span className="clp-mono">{tel || "—"}</span></div>
        </CeldaDetalle>
        <CeldaDetalle titulo="Uso" secundario={<>{p.uso.operaciones} {p.uso.operaciones === 1 ? "operación" : "operaciones"} · tarifa desde <b className="clp-mono">{desde != null ? formatoMoneda(desde) : "—"}</b></>}>
          <b className="clp-dfr-num clp-mono">{formatoMoneda(p.uso.pagado)}</b>
          <span className="clp-dfr-et">total pagado</span>
        </CeldaDetalle>
        <CeldaDetalle titulo="Última Asignación" secundario={p.ultimaAsignacion ? <><b className="clp-mono">{formatoMoneda(p.ultimaAsignacion.monto)}</b> · {formatoFecha(p.ultimaAsignacion.fecha)}</> : "Aún no se asigna en operaciones"}>
          {p.ultimaAsignacion ? (
            <>
              <b className="clp-mono">{p.ultimaAsignacion.folio}</b>
              <span className="clp-dfr-et">{p.ultimaAsignacion.servicio}</span>
            </>
          ) : <b>Sin asignaciones</b>}
        </CeldaDetalle>
      </FranjaDetalle>
    );
  };

  if (modo.tipo === "registro") {
    return <RegistroProveedor key={`${modo.editando?.id ?? "nuevo"}-${modo.n}`} editando={modo.editando} aduanas={aduanas} onVolver={volver} />;
  }

  return (
    <div className={`clp-cli ${modo.tipo === "saliendo" ? "clp-rc-saliendo" : ""} ${volviendo ? "clp-rc-volviendo" : ""}`}>
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">Proveedores</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => descargarCsv("proveedores", columnasCsv, proveedores)}>
            <Download className="h-4 w-4" /> Exportar
          </button>
          {puedeEditar ? (
            <button type="button" className="clp-btn clp-btn-primary" onClick={() => abrirRegistro(null)}>
              <Plus className="h-4 w-4" /> Registrar Proveedor
            </button>
          ) : null}
        </div>
      </div>

      <DataTable
        className="clp-cli-tabla"
        filas={proveedores}
        columnas={columnas}
        idFila={(p) => p.id}
        textoBusqueda={(p) => `${p.razonSocial} ${p.rfc} ${p.direccion} ${ETIQUETA_TIPO_PROVEEDOR[p.tipoProveedor]} ${p.servicios.map((s) => s.nombre).join(" ")}`}
        placeholderBusqueda="Razón social, RFC, dirección o servicio"
        nombreRegistros="proveedores"
        filtros={filtros}
        ordenInicial={{ columna: "fecha", dir: "desc" }}
        recordarComo="proveedores"
        vistaAlterna={{ etiqueta: "Tarjetas", icono: <LayoutGrid aria-hidden />, porPagina: porPaginaFichas, render: tarjetas }}
        flotante
        expandir={expandir}
        vacio={
          <VacioInicio
            icono={<Truck aria-hidden />}
            titulo="Aún no hay proveedores"
            texto="Registra el primero con «Registrar proveedor», arriba a la derecha."
            pasos={[
              { icono: <IdCard aria-hidden />, titulo: "Carga su constancia fiscal", texto: "Razón social, RFC y domicilio se llenan solos desde el PDF." },
              { icono: <LayoutGrid aria-hidden />, titulo: "Marca servicios y tarifas", texto: "Elige los servicios que presta y su tarifa por servicio." },
              { icono: <BriefcaseBusiness aria-hidden />, titulo: "Asígnalo en Pagos a Terceros", texto: "Dentro de cada operación, al registrar un gasto.", hecho: { n: operacionesAbiertas, uno: "operación abierta", varios: "operaciones abiertas" }, href: "/operaciones" },
            ]}
          />
        }
      />

      {morph ? (
        <MorphModal
          key={`${morph.proveedor.id}-${morph.doc ? "doc" : "det"}`}
          origen={morph.origen}
          datos={morph.doc ? constanciaMorph(morph.proveedor) : detalleMorph(morph.proveedor)}
          alCerrar={() => setMorph(null)}
        />
      ) : null}
    </div>
  );
}
