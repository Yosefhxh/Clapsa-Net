"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Plus, Send, X } from "lucide-react";
import { Clock, ExternalLink, Eye, Pencil, Trash2, Upload } from "@/shared/components/ui/iconos";
import { useConfirmar, usePedirTexto } from "@/shared/components/ui/Confirmar";
import { Pill, type TonoPill } from "@/shared/components/ui/Pill";
import { useSession } from "@/features/session";
import { useAhora } from "@/shared/hooks/useAhora";
import { useToast } from "@/shared/components/ui/Toast";
import { duracionMinima, movimientoReducido } from "@/shared/utils/animacion";
import { formatoFechaHora, formatoMoneda } from "@/shared/utils/formato";
import {
  ETAPAS, ETIQUETA_ESTADO_ETAPA, aceptaCategoria, bloqueoOrden, etapaQueSigue, camposVisibles, docsObligatorios, documentosPendientes, etaRelativa, formatoCategoria, hoyIso,
  nombreDocumento, permisoEtapa, requisitos, TIPO_CONCEPTO, type CampoEtapa, type CategoriaDoc, type Etapa, type EstadoEtapa, type ProcesoOp, type Requisito,
} from "../../domain/etapas";
import {
  actualizarMontoCargoAction, agregarCargoAction, completarEtapaProcesoAction, eliminarArchivoEtapaAction, eliminarCargoAction,
  guardarDatosEtapaAction, reabrirOperacionAction, revisarArchivoEtapaAction, subirArchivoEtapaAction,
} from "../../actions/operaciones-actions";
import { calcularCuenta } from "./TabCuentaGastos";
import { etapaDelServicio } from "@/features/proveedores/servicios";
import type { ArchivoEtapaVista, OperacionDetalle } from "../../types/vistas";

/** Campos del pago dentro de la etapa con proforma (van debajo del título «Pago»). */
/** El importe pagado se compara con los impuestos de la proforma (solo avisa). */
const IMPORTE_PAGADO = "importePagado";
const TONO: Record<EstadoEtapa, TonoPill> = { pen: "neutro", prc: "alerta", rec: "riesgo", ok: "ok" };
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const tipoArchivo = (a: ArchivoEtapaVista) => (a.mime.startsWith("image/") ? "Imagen" : "PDF");

/* ---------- Anillo de requisitos: un arco por requisito, como la maqueta ---------- */

const C = 62, R = 52;
const punto = (a: number) => { const r = ((a - 90) * Math.PI) / 180; return `${(C + R * Math.cos(r)).toFixed(2)} ${(C + R * Math.sin(r)).toFixed(2)}`; };
const arco = (a0: number, a1: number) => `M ${punto(a0)} A ${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${punto(a1)}`;

function Anillo({ req, clave }: { req: Requisito[]; clave: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<number | null>(null);
  const n = req.length, hechos = req.filter((r) => r.ok).length;
  const paso = 360 / Math.max(1, n), hueco = n > 1 ? Math.min(20, paso * 0.4) : 0;
  const segs = req.map((r, i) => {
    const a0 = i * paso + hueco / 2, a1 = n > 1 ? (i + 1) * paso - hueco / 2 : 359.99;
    return { r, a0, a1, d: arco(a0, a1) };
  });
  // Al entrar a la etapa, lo cumplido se dibuja como un solo trazo que recorre el anillo.
  useEffect(() => {
    const el = svg.current;
    if (!el || movimientoReducido()) return;
    const ok = [...el.querySelectorAll<SVGPathElement>("path.ok")];
    if (!ok.length) return;
    const tramos = ok.map((p) => ({ p, a0: Number(p.dataset.a0), a1: Number(p.dataset.a1), d: p.getAttribute("d") ?? "" }));
    const total = tramos.reduce((t, x) => t + (x.a1 - x.a0), 0), dur = Math.min(1100, 600 + tramos.length * 80);
    const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let ini: number | null = null, raf = 0;
    tramos.forEach((x) => { x.p.style.visibility = "hidden"; });
    const cuadro = (ts: number) => {
      ini ??= ts;
      const t = Math.min(1, (ts - ini) / dur);
      let resto = suave(t) * total;
      for (const x of tramos) {
        const largo = x.a1 - x.a0, v = Math.min(largo, Math.max(0, resto));
        resto -= largo;
        if (v <= 0.3) { x.p.style.visibility = "hidden"; continue; }
        x.p.style.visibility = "";
        x.p.setAttribute("d", v >= largo ? x.d : arco(x.a0, x.a0 + v));
      }
      if (t < 1) raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => { cancelAnimationFrame(raf); tramos.forEach((x) => { x.p.style.visibility = ""; x.p.setAttribute("d", x.d); }); };
    // Solo al cambiar de etapa (no a cada tecla).
  }, [clave]);
  const t = tip != null ? segs[tip]?.r : null;
  return (
    <div className="clp-et-anillo">
      <div className="clp-ox-sub">Requisitos</div>
      <div className="clp-et-anillo-c">
        <svg ref={svg} viewBox="0 0 124 124" role="group" aria-label={`${hechos} de ${n} requisitos completados`}>
          {segs.map((s, i) => (
            <path
              key={`${clave}-${i}`} className={`${s.r.ok ? "ok" : ""} ${tip === i ? "activo" : ""}`} d={s.d} data-a0={s.a0} data-a1={s.a1}
              tabIndex={0} role="img" aria-label={`${s.r.t}: ${s.r.ok ? "completado" : "pendiente"}`}
              onMouseEnter={() => setTip(i)} onMouseLeave={() => setTip(null)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}
            />
          ))}
        </svg>
        <div className={`clp-et-anillo-tip ${t ? "on" : ""}`} aria-hidden="true">
          {t ? <><b className={t.ok ? "" : "pen"}>{t.ok ? "Completado" : "Pendiente"}</b> · {t.t}</> : null}
        </div>
      </div>
    </div>
  );
}

/** Tiempo de una etapa: «45 min», «5 h», «2 d 4 h». */
function duracion(ms: number) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ""}`;
}

/* ---------- Documentos de la etapa: recuadros para subir y los ya subidos ---------- */

function Miniatura({ a }: { a: ArchivoEtapaVista }) {
  const img = a.mime.startsWith("image/");
  return (
    <a href={a.url} target="_blank" rel="noreferrer" className={`clp-et-mini ${img ? "img" : ""}`} title={`Ver ${a.nombre}`} aria-label={`Ver ${a.nombre}`}>
      {img ? <img src={a.url} alt="" /> : <span className="clp-et-mini-tipo">PDF</span>}
      <span className={`clp-et-mini-ok ${a.revision === "PENDIENTE" ? "pen" : a.revision === "RECHAZADO" ? "rech" : ""}`}>{a.revision === "PENDIENTE" ? <Clock aria-hidden /> : a.revision === "RECHAZADO" ? <X aria-hidden /> : <Check aria-hidden />}</span>
    </a>
  );
}

function RecuadroVacio({ titulo, req, formato, acepta, alSubir, mas }: { titulo: string; req: boolean; formato: string; acepta: string; alSubir: (f: File[]) => Promise<void>; mas?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [cargando, setCargando] = useState(false);
  const subir = async (fs: File[]) => {
    if (!fs.length) return;
    const animar = !movimientoReducido(), resto = duracionMinima(animar ? 1250 : 0);
    setCargando(true);
    await alSubir(fs);
    setTimeout(() => setCargando(false), resto());
  };
  return (
    <button
      type="button" className={`clp-et-pil vacia ${encima ? "encima" : ""} ${cargando ? "cargando" : ""}`} title="Haz clic o suelta aquí el archivo"
      aria-label={`Subir ${titulo}${req ? ", obligatorio" : ""}`} onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)}
      onDrop={(e) => { e.preventDefault(); setEncima(false); void subir([...e.dataTransfer.files]); }}
    >
      <input ref={input} type="file" className="sr-only" tabIndex={-1} accept={acepta} multiple={mas} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; void subir(fs); }} />
      <span className="clp-et-pil-ico">{cargando ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />}</span>
      <span className="clp-et-pil-t">{titulo}{req ? <em>*</em> : null}</span>
      <span className="clp-et-pil-acc">{cargando ? "Subiendo…" : "Subir Archivo"}</span>
      <span className="clp-et-pil-fmt">{formato} · 5 MB</span>
    </button>
  );
}

/** Revisión de Cumplimiento en una línea: quién y cuándo aprobó, el motivo del rechazo o que espera revisión. */
function textoRevision(a: ArchivoEtapaVista) {
  if (a.revision === "PENDIENTE") return "Pendiente de aprobación";
  const quien = [a.revisadoPor, a.revisadoEn ? formatoFechaHora(a.revisadoEn) : null].filter(Boolean).join(" · ");
  return a.revision === "APROBADO" ? `Aprobado${quien ? ` · ${quien}` : ""}` : `Rechazado${a.motivo ? `: ${a.motivo}` : ""}${quien ? ` · ${quien}` : ""}`;
}

function RecuadroLleno({ a, titulo, lectura, alQuitar, alRevisar }: { a: ArchivoEtapaVista; titulo: string; lectura: boolean; alQuitar: () => Promise<void>; alRevisar?: (d: "APROBADO" | "RECHAZADO") => Promise<void> }) {
  const [quitando, setQuitando] = useState(false);
  const [revisando, setRevisando] = useState(false);
  const rev = a.revision === "PENDIENTE" ? "rev-pen" : a.revision === "RECHAZADO" ? "rev-rech" : "";
  const revisar = (d: "APROBADO" | "RECHAZADO") => async () => { setRevisando(true); await alRevisar?.(d); setRevisando(false); };
  return (
    <div className={`clp-et-pil ok ${rev} ${quitando ? "quitando" : ""}`} title={`${a.nombre} · ${titulo} · ${tipoArchivo(a)} · ${kb(a.tamano)} · ${formatoFechaHora(a.fecha)}${a.subidoPor ? ` · Subido por ${a.subidoPor}` : ""} · ${textoRevision(a)}`}>
      <Miniatura a={a} />
      <span className="clp-et-pil-t">{a.nombre}</span>
      <span className="clp-et-pil-meta">{tipoArchivo(a)} · {kb(a.tamano)}</span>
      <span className={`clp-et-pil-rev ${rev}`}>{textoRevision(a)}</span>
      <span className="clp-et-pil-accs">
        {alRevisar ? (
          <>
            <button type="button" className="clp-et-pil-b aprobar" title="Aprobar documento" aria-label={`Aprobar ${a.nombre}`} disabled={revisando} onClick={() => void revisar("APROBADO")()}><Check aria-hidden /></button>
            <button type="button" className="clp-et-pil-b peligro" title="Rechazar documento" aria-label={`Rechazar ${a.nombre}`} disabled={revisando} onClick={() => void revisar("RECHAZADO")()}><X aria-hidden /></button>
          </>
        ) : null}
        <a className="clp-et-pil-b" href={a.url} target="_blank" rel="noreferrer" title="Ver" aria-label={`Ver ${a.nombre}`}><Eye aria-hidden /></a>
        {lectura ? null : (
          <button type="button" className="clp-et-pil-b peligro" title="Quitar documento" aria-label={`Quitar ${a.nombre}`} disabled={quitando}
            onClick={async () => { const resto = duracionMinima(movimientoReducido() ? 0 : 700); setQuitando(true); await alQuitar(); setTimeout(() => setQuitando(false), resto()); }}>
            <X aria-hidden />
          </button>
        )}
      </span>
    </div>
  );
}

function RecuadroFotos({ fotos, lectura, alSubir, alQuitar, alRevisar }: { fotos: ArchivoEtapaVista[]; lectura: boolean; alSubir: (f: File[]) => Promise<void>; alQuitar: (a: ArchivoEtapaVista) => Promise<void>; alRevisar?: (d: "APROBADO" | "RECHAZADO") => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [revisando, setRevisando] = useState(false);
  const pen = fotos.filter((f) => f.revision === "PENDIENTE").length, apr = fotos.filter((f) => f.revision === "APROBADO").length;
  const rev = apr ? "" : pen ? "rev-pen" : "rev-rech";
  const textoRev = apr ? `${apr} ${apr === 1 ? "aprobada" : "aprobadas"}${pen ? ` · ${pen} por aprobar` : ""}` : pen ? `${pen} pendiente${pen === 1 ? "" : "s"} de aprobación` : "Rechazadas: sube nuevas";
  const [encima, setEncima] = useState(false);
  const max = 3, tam = fotos.reduce((t, f) => t + f.tamano, 0);
  return (
    <div
      className={`clp-et-pil ok fotos ${rev} ${encima ? "encima" : ""}`} role={lectura ? undefined : "button"} tabIndex={lectura ? undefined : 0}
      title={lectura ? undefined : "Haz clic o suelta aquí para agregar más fotos"}
      onClick={(e) => { if (!lectura && !(e.target as HTMLElement).closest("a,button")) input.current?.click(); }}
      onKeyDown={(e) => { if (!lectura && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); input.current?.click(); } }}
      onDragOver={(e) => { if (lectura) return; e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)}
      onDrop={(e) => { if (lectura) return; e.preventDefault(); setEncima(false); void alSubir([...e.dataTransfer.files]); }}
    >
      {lectura ? null : <input ref={input} type="file" className="sr-only" tabIndex={-1} accept={aceptaCategoria("fotos")} multiple onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; void alSubir(fs); }} />}
      <span className="clp-et-abanico">{fotos.slice(0, 3).map((f, i) => <span key={f.id} className={`f${i}`}><Miniatura a={f} /></span>)}</span>
      <span className="clp-et-fotos-lista">
        {fotos.slice(0, max).map((f) => (
          <span key={f.id} className="clp-et-foto">
            <a href={f.url} target="_blank" rel="noreferrer" title={`Ver ${f.nombre}`}>{f.nombre}</a>
            {lectura ? null : <button type="button" title="Quitar foto" aria-label={`Quitar ${f.nombre}`} onClick={() => void alQuitar(f)}><X aria-hidden /></button>}
          </span>
        ))}
      </span>
      <span className="clp-et-pil-meta">{fotos.length} {fotos.length === 1 ? "foto" : "fotos"}{fotos.length > max ? ` (+${fotos.length - max} más)` : ""} · {kb(tam)}{lectura ? null : <> · <span className="clp-et-pil-acc">Agregar Más</span></>}</span>
      <span className={`clp-et-pil-rev ${rev}`}>{textoRev}</span>
      {alRevisar ? (
        <span className="clp-et-pil-accs">
          <button type="button" className="clp-et-pil-b aprobar" title="Aprobar las fotos pendientes" aria-label="Aprobar las fotos pendientes" disabled={revisando} onClick={async () => { setRevisando(true); await alRevisar("APROBADO"); setRevisando(false); }}><Check aria-hidden /></button>
          <button type="button" className="clp-et-pil-b peligro" title="Rechazar las fotos pendientes" aria-label="Rechazar las fotos pendientes" disabled={revisando} onClick={async () => { setRevisando(true); await alRevisar("RECHAZADO"); setRevisando(false); }}><X aria-hidden /></button>
        </span>
      ) : null}
    </div>
  );
}

function DocumentosEtapa({ op, proc, e, lectura, revisor }: { op: OperacionDetalle; proc: ProcesoOp; e: Etapa; lectura: boolean; revisor: number | null }) {
  const avisar = useToast();
  const pedirMotivo = usePedirTexto();
  const d = proc.datos[e.k] ?? {};
  const archivos = op.archivos.filter((a) => a.etapa === e.k);
  const obligatorios = docsObligatorios(proc, e);
  // Lo que pide la etapa (sin «otros»); el acta solo con semáforo rojo o si ya se subió.
  const cats = e.docs.filter((c) => c !== "otros" && (c !== "acta" || d.resultado === "rojo" || archivos.some((a) => a.categoria === "acta")));
  const subir = (cat: CategoriaDoc) => async (fs: File[]) => {
    for (const f of fs) {
      const fd = new FormData();
      fd.set("archivo", f);
      const r = await subirArchivoEtapaAction(op.id, e.k, cat, fd);
      if (!r.ok) { avisar(r.error, "error"); return; }
    }
    avisar(fs.length > 1 ? `${fs.length} archivos subidos` : `${nombreDocumento(cat, e.k, op.tipo, op.medio)} subido`);
  };
  const quitar = (a: ArchivoEtapaVista) => async () => {
    const r = await eliminarArchivoEtapaAction(op.id, a.id);
    if (!r.ok) avisar(r.error, "error");
  };
  const nom = (c: CategoriaDoc) => nombreDocumento(c, e.k, op.tipo, op.medio);
  // Cumplimiento aprueba o rechaza lo que espera revisión (nunca lo que él mismo subió).
  const revisar = (lista: ArchivoEtapaVista[]) => {
    const pendientes = revisor == null ? [] : lista.filter((a) => a.revision === "PENDIENTE" && a.subidoPorId !== revisor);
    if (!pendientes.length) return undefined;
    const nombre = pendientes.length === 1 ? pendientes[0].nombre : `${pendientes.length} fotos`;
    return async (d: "APROBADO" | "RECHAZADO") => {
      let motivo = "";
      if (d === "RECHAZADO") {
        const t = await pedirMotivo({ titulo: "Rechazar documento", texto: `${nombre} no contará para completar la etapa hasta que se suba de nuevo y se apruebe.`, ok: "Rechazar", peligro: true, campo: { etiqueta: "Motivo del rechazo", placeholder: "Ej. La factura no coincide con la lista de empaque", minimo: 5 } });
        if (t == null) return;
        motivo = t;
      }
      for (const a of pendientes) {
        const r = await revisarArchivoEtapaAction(op.id, a.id, d, motivo);
        if (!r.ok) { avisar(r.error, "error"); return; }
      }
      avisar(`${nombre} ${d === "APROBADO" ? "aprobado" : "rechazado"}${pendientes.length > 1 ? "s" : ""}`);
    };
  };
  const pils: React.ReactNode[] = [];
  for (const c of cats) {
    const de = archivos.filter((a) => a.categoria === c);
    if (c === "fotos" && de.length) { pils.push(<RecuadroFotos key="fotos" fotos={de} lectura={lectura} alSubir={subir("fotos")} alQuitar={(a) => quitar(a)()} alRevisar={revisar(de)} />); continue; }
    de.forEach((a) => pils.push(<RecuadroLleno key={a.id} a={a} titulo={nom(c)} lectura={lectura} alQuitar={quitar(a)} alRevisar={revisar([a])} />));
    if (!lectura && !de.length) pils.push(<RecuadroVacio key={`v-${c}`} titulo={nom(c)} req={obligatorios.includes(c)} formato={formatoCategoria(c)} acepta={aceptaCategoria(c)} alSubir={subir(c)} mas={c === "fotos"} />);
  }
  archivos.filter((a) => a.categoria === "otros").forEach((a) => pils.push(<RecuadroLleno key={a.id} a={a} titulo="Otros Documentos" lectura={lectura} alQuitar={quitar(a)} alRevisar={revisar([a])} />));
  if (!lectura && e.docs.includes("otros")) pils.push(<RecuadroVacio key="v-otros" titulo="Otros Documentos" req={false} formato="PDF o Imagen" acepta={aceptaCategoria("otros")} alSubir={subir("otros")} />);
  if (!pils.length) return <div className="clp-et-pils n1"><div className="clp-et-pil sin-docs"><span className="clp-et-pil-ico"><Upload aria-hidden /></span><span className="clp-et-pil-t">Sin documentos en esta etapa</span></div></div>;
  // Como los contenedores: se reparten el espacio según cuántos son; con 4 o más pasan a la forma compacta.
  const n = pils.length;
  const clase = n === 1 ? "n1" : n === 2 ? "n2" : n === 3 ? "tres" : n === 4 ? "n4" : n <= 6 ? "n6" : n <= 8 ? "n8" : n <= 12 ? "n12" : "nmas";
  return <div className={`clp-et-pils ${clase}`}>{pils}</div>;
}

/* ---------- Observaciones de la etapa ---------- */

function Observaciones({ valor, editable, alGuardar }: { valor: string; editable: boolean; alGuardar: (t: string) => Promise<boolean> }) {
  const [abierta, setAbierta] = useState(false);
  const [cierre, setCierre] = useState<null | "cerrando" | "borrando">(null);
  const [entra, setEntra] = useState(false);
  const [texto, setTexto] = useState(valor);
  const [guardando, setGuardando] = useState(false);
  const limpio = valor.trim().replace(/\s+/g, " ");
  if (!editable) return <span className="clp-pe-obs-leer" title={valor || undefined}><Pencil aria-hidden /><span>{limpio ? <>Observaciones · <em>«{limpio}»</em></> : "Sin observaciones"}</span></span>;
  const cerrar = (borrando = false) => {
    if (cierre) return;
    if (movimientoReducido()) { setAbierta(false); return; }
    setCierre(borrando ? "borrando" : "cerrando");
    setTimeout(() => { setAbierta(false); setCierre(null); setEntra(true); }, borrando ? 680 : 460);
  };
  const guardar = async (t: string) => { setGuardando(true); const ok = await alGuardar(t); setGuardando(false); if (ok) cerrar(t.trim() === "" && !!valor); };
  if (!abierta) return (
    <button type="button" className={`clp-pe-obs-btn ${entra ? "entra" : ""}`} onAnimationEnd={() => setEntra(false)} onClick={() => { setTexto(valor); setAbierta(true); }}>
      <Pencil aria-hidden /><span>{limpio ? <>Observaciones · <em>«{limpio}»</em></> : "Agregar Observaciones"}</span>
    </button>
  );
  return (
    <div className={`clp-pe-obs ${cierre ? "cerrando" : ""} ${cierre === "borrando" ? "borrando" : ""}`}>
      <textarea className="clp-input" autoFocus maxLength={1000} placeholder="Notas de esta etapa" aria-label="Observaciones" value={texto}
        onChange={(ev) => setTexto(ev.target.value)}
        onKeyDown={(ev) => { if (ev.key === "Escape") { setTexto(valor); cerrar(); } if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey || !ev.shiftKey)) { ev.preventDefault(); void guardar(texto); } }} />
      <div className="clp-pe-obs-accs">
        {valor ? <button type="button" className="borrar" aria-label="Eliminar observación" title="Eliminar observación" disabled={guardando} onClick={() => void guardar("")}><Trash2 aria-hidden /></button> : null}
        <button type="button" className="ok" aria-label="Agregar observación" title="Agregar observación (Enter)" disabled={guardando || texto.trim() === valor.trim()} onClick={() => void guardar(texto)}>{guardando ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}</button>
      </div>
    </div>
  );
}

/* ---------- Campo de una etapa ---------- */

function Campo({ f, k, valor, lectura, hoy, req, extraEtiqueta, alCambiar, ayuda }: {
  f: CampoEtapa; k: string; valor: string; lectura: boolean; hoy: string; req: boolean; extraEtiqueta?: React.ReactNode;
  alCambiar: (v: string, inmediato: boolean) => void; ayuda?: React.ReactNode;
}) {
  const id = `et-${k}-${f.k}`;
  const estrella = req ? <em className="clp-et-ast">*</em> : null;
  const etiqueta = f.t === "seg"
    ? <span className="clp-label" id={`${id}-l`}>{f.l}{estrella}</span>
    : <label className="clp-label" htmlFor={id}>{f.l}{estrella}{extraEtiqueta}</label>;
  let input: React.ReactNode;
  if (f.t === "seg") {
    input = (
      <div className="clp-et-seg" role="group" aria-labelledby={`${id}-l`} id={id}>
        {f.op!.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={valor === v} disabled={lectura} onClick={() => alCambiar(v, true)}>
            {f.puntos ? <i style={{ background: f.puntos[v] }} /> : v === "Realizado" ? <Check aria-hidden /> : null}{t}
          </button>
        ))}
      </div>
    );
  } else if (f.t === "select") {
    input = (
      <div className="clp-et-select">
        <select id={id} className="clp-input" value={valor} disabled={lectura} onChange={(e) => alCambiar(e.target.value, true)}>
          <option value="">{f.ph ?? "Elige una opción"}</option>
          {f.op!.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
        <ChevronDown aria-hidden />
      </div>
    );
  } else if (f.t === "check") {
    input = (
      <label className="clp-et-toggle">
        <input id={id} type="checkbox" checked={valor === f.valor} disabled={lectura} onChange={(e) => alCambiar(e.target.checked ? f.valor! : "", true)} />
        <span className="clp-et-toggle-ico"><Check aria-hidden /></span>{f.txt}
      </label>
    );
  } else if (f.t === "area") {
    input = <textarea id={id} className="clp-input" placeholder={f.ph} value={valor} disabled={lectura} maxLength={1000} onChange={(e) => alCambiar(e.target.value, false)} />;
  } else if (f.t === "date") {
    input = <input id={id} type="date" className="clp-input" value={valor} max={f.k === "eta" ? undefined : hoy} disabled={lectura} onChange={(e) => alCambiar(e.target.value, true)} />;
  } else if (f.t === "ped") {
    input = (
      <input id={id} className="clp-input clp-mono" inputMode="numeric" maxLength={21} placeholder="AA AA PPPP NNNNNNN" value={valor} disabled={lectura}
        onChange={(e) => alCambiar(e.target.value.replace(/[^\d ]/g, ""), false)} />
    );
  } else if (f.t === "monto") {
    input = <input id={id} className="clp-input clp-mono" inputMode="decimal" placeholder="0.00" value={valor} disabled={lectura} onChange={(e) => alCambiar(e.target.value.replace(/[^\d.,]/g, ""), false)} />;
  } else {
    const numerico = f.k === "fraccion" || f.k === "nico";
    input = <input id={id} className="clp-input" inputMode={numerico ? "numeric" : undefined} placeholder={f.ph} value={valor} disabled={lectura} maxLength={f.k === "nico" ? 2 : f.k === "fraccion" ? 11 : 200} onChange={(e) => alCambiar(e.target.value, false)} />;
  }
  return <div className={`clp-et-campo t-${f.t} ${f.ancho ? "ancho" : ""}`}>{etiqueta}{input}{ayuda}</div>;
}

/* ---------- Proforma (etapa de pago): conceptos con importe, como la maqueta ---------- */

function MontoConcepto({ op, id, concepto, monto }: { op: OperacionDetalle; id: string; concepto: string; monto: number }) {
  const avisar = useToast();
  const [v, setV] = useState(String(monto));
  const aplicar = async () => {
    const n = Number(v.replace(/[$,\s]/g, ""));
    if (!(n > 0)) { avisar("El importe debe ser un número mayor a cero.", "error"); setV(String(monto)); return; }
    if (Math.round(n * 100) / 100 === monto) return;
    const r = await actualizarMontoCargoAction(op.id, id, n);
    if (!r.ok) { avisar(r.error, "error"); setV(String(monto)); }
  };
  return <input className="clp-input clp-mono clp-et-monto" inputMode="decimal" value={v} aria-label={`Importe de ${concepto}`}
    onChange={(ev) => setV(ev.target.value)} onBlur={() => void aplicar()} onKeyDown={(ev) => { if (ev.key === "Enter") (ev.target as HTMLInputElement).blur(); }} />;
}

/** Tipo corto para la columna de la proforma. */
const TIPO_CORTO: Record<string, string> = { CONTRIBUCION: "Impuestos", HONORARIO: "Honorarios", OTRO: "Otro" };

/** Proforma: conceptos con importe y subtotales por tipo. */
function Proforma({ op, lectura, aviso }: { op: OperacionDetalle; lectura: boolean; aviso?: React.ReactNode }) {
  const { puede } = useSession();
  const avisar = useToast();
  const editable = !lectura && puede("cuenta.emitir");
  const [form, setForm] = useState({ tipo: "CONTRIBUCION" as keyof typeof TIPO_CONCEPTO, concepto: "", monto: "" });
  const [enviando, setEnviando] = useState(false);
  const suma = (t?: string) => op.cargos.filter((c) => !t || c.tipo === t).reduce((a, c) => a + c.monto, 0);
  const total = suma(), impuestos = suma("CONTRIBUCION"), honorarios = suma("HONORARIO"), otros = suma("OTRO");
  const agregar = async () => {
    const monto = Number(form.monto.replace(/[$,\s]/g, ""));
    if (form.concepto.trim().length < 3) { avisar("Escribe el concepto (IGI, IVA, DTA, honorarios…).", "error"); return; }
    if (!(monto > 0)) { avisar("El importe debe ser un número mayor a cero.", "error"); return; }
    setEnviando(true);
    const r = await agregarCargoAction(op.id, { tipo: form.tipo, concepto: form.concepto.trim(), monto, moneda: "MXN" });
    setEnviando(false);
    if (!r.ok) { avisar(r.error, "error"); return; }
    setForm((f) => ({ ...f, concepto: "", monto: "" }));
  };
  const quitar = async (id: string) => { const r = await eliminarCargoAction(op.id, id); if (!r.ok) avisar(r.error, "error"); };

  const columnas = (
    <colgroup><col className="c-tipo" /><col /><col className="c-imp" />{editable ? <col className="c-acc" /> : null}</colgroup>
  );
  return (
    <div className="clp-et-bloque clp-et-pf-tabla">
      <div className="clp-et-pf-h">
        <div className="clp-et-pf-t"><div className="clp-ox-sub clp-et-sub">Proforma</div>{aviso}</div>
      </div>
      <div className="clp-et-pf-scroll">
        <table className="clp-et-tabla">
          {columnas}
          <thead><tr><th>Tipo</th><th>Concepto</th><th className="num">Importe (MXN)</th>{editable ? <th className="acc" /> : null}</tr></thead>
          <tbody>
            {op.cargos.length ? op.cargos.map((c) => (
              <tr key={c.id}>
                <td>{TIPO_CORTO[c.tipo] ?? c.tipo}</td>
                <td title={c.concepto}>{c.concepto}</td>
                <td className="num">{editable ? <MontoConcepto op={op} id={c.id} concepto={c.concepto} monto={c.monto} /> : <span className="clp-mono">{formatoMoneda(c.monto)}</span>}</td>
                {editable ? <td className="acc"><button type="button" className="clp-ib peligro" title="Quitar concepto" aria-label={`Quitar ${c.concepto}`} onClick={() => void quitar(c.id)}><Trash2 aria-hidden /></button></td> : null}
              </tr>
            )) : editable ? null : <tr className="vacia"><td colSpan={3}>Sin conceptos en la proforma.</td></tr>}
          </tbody>
        </table>
      </div>
      <table className="clp-et-tabla clp-et-pf-pie">
        {columnas}
        <tbody>
          {editable ? (
            <tr className="nueva">
              <td><div className="clp-et-select"><select className="clp-input" aria-label="Tipo de concepto" form="et-pf-form" value={form.tipo} onChange={(ev) => setForm({ ...form, tipo: ev.target.value as typeof form.tipo })}>
                <option value="CONTRIBUCION">Impuestos</option><option value="HONORARIO">Honorarios</option><option value="OTRO">Otro concepto</option>
              </select><ChevronDown aria-hidden /></div></td>
              <td><input className="clp-input" aria-label="Concepto" form="et-pf-form" list="et-pf-sug" placeholder="IGI, IVA, DTA, honorarios…" maxLength={80} value={form.concepto} onChange={(ev) => setForm({ ...form, concepto: ev.target.value })} />
                <datalist id="et-pf-sug"><option>IGI</option><option>IVA de importación</option><option>DTA</option><option>PRV</option><option>Honorarios del despacho</option><option>Validación electrónica</option></datalist></td>
              <td><input className="clp-input clp-mono num" aria-label="Importe" form="et-pf-form" inputMode="decimal" placeholder="0.00" value={form.monto} onChange={(ev) => setForm({ ...form, monto: ev.target.value })} /></td>
              <td className="acc"><button type="submit" form="et-pf-form" className="clp-ib" title="Agregar concepto" aria-label="Agregar concepto" disabled={enviando}>{enviando ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}</button></td>
            </tr>
          ) : null}
          <tr className="tot">
            <td colSpan={2}>Total de la proforma<small className="clp-et-pf-subs">{[["Impuestos", impuestos], ["Honorarios", honorarios], ["Otros", otros]].filter(([, m]) => (m as number) > 0).map(([t, m]) => `${t} ${formatoMoneda(m as number)}`).join(" · ")}</small></td>
            <td className="num clp-mono">{formatoMoneda(total)}</td>{editable ? <td /> : null}
          </tr>
        </tbody>
      </table>
      {editable ? <form id="et-pf-form" hidden onSubmit={(ev) => { ev.preventDefault(); void agregar(); }} /> : null}
    </div>
  );
}

/* ---------- Resumen de la cuenta de gastos (etapa de cierre) ---------- */

function ResumenCuenta({ op, alIrCuenta }: { op: OperacionDetalle; alIrCuenta: () => void }) {
  const c = calcularCuenta(op);
  const suma = (xs: { monto: number }[]) => xs.reduce((a, x) => a + x.monto, 0);
  const imp = suma(c.contribuciones), prov = suma(c.servicios), otros = suma(c.otros), hon = suma(c.honorarios);
  const m = (v: number) => <td className="num clp-mono">{formatoMoneda(v)}</td>;
  return (
    <table className="clp-et-tabla">
      <thead><tr><th>Concepto</th><th className="num">Importe <button type="button" className="clp-et-ir" title="Ver en Cuenta de Gastos" aria-label="Ver en Cuenta de Gastos" onClick={alIrCuenta}><ExternalLink aria-hidden /></button></th></tr></thead>
      <tbody>
        <tr className="sub"><td colSpan={2}>Gastos por cuenta del cliente</td></tr>
        <tr><td>Impuestos pagados</td>{m(imp)}</tr>
        <tr><td>Gastos de proveedores ({c.servicios.length})</td>{m(prov)}</tr>
        <tr><td>Otros gastos</td>{m(otros)}</tr>
        <tr className="fuerte"><td>Total de gastos</td>{m(imp + prov + otros)}</tr>
        <tr className="sub"><td colSpan={2}>Servicios de la agencia</td></tr>
        <tr><td>Honorarios del despacho</td>{m(hon)}</tr>
        <tr><td>IVA {Math.round(op.agencia.ivaHonorarios * 100)}% de honorarios</td>{m(c.iva)}</tr>
        <tr className="fuerte"><td>Total de honorarios</td>{m(hon + c.iva)}</tr>
        <tr className="tot"><td>Total de la cuenta de gastos</td>{m(c.total)}</tr>
      </tbody>
    </table>
  );
}

/* ---------- Servicios de proveedores de la etapa (se capturan en Pagos a Terceros) ---------- */

function ServiciosEtapa({ op, etapa, alIrGastos }: { op: OperacionDetalle; etapa: string; alIrGastos: () => void }) {
  const servs = op.gastos.filter((g) => etapaDelServicio(op.tipo, g.servicioClave) === etapa);
  if (!servs.length) return null;
  return (
    <div className="clp-et-bloque">
      <div className="clp-et-servs-h"><span className="clp-ox-sub">Servicios de proveedores</span>
        <button type="button" className="clp-et-ir" title="Ver en Pagos a Terceros" aria-label="Ver en Pagos a Terceros" onClick={alIrGastos}><ExternalLink aria-hidden /></button></div>
      <table className="clp-et-tabla">
        <thead><tr><th>Servicio</th><th>Proveedor</th><th className="num">Importe</th></tr></thead>
        <tbody>{servs.map((g) => <tr key={g.id}><td>{g.servicio}</td><td>{g.proveedor.razonSocial}</td><td className="num clp-mono">{formatoMoneda(g.monto)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/* ---------- Pestaña Proceso ---------- */

interface Props {
  op: OperacionDetalle;
  /** Etapa que se muestra (1 a 8 en importación, 1 a 6 en exportación). */
  fase: number;
  alElegirFase: (fase: number) => void;
  alIrDatos: () => void;
  alIrCuenta: () => void;
  alIrGastos: () => void;
}

export function TabProceso({ op, fase, alElegirFase, alIrDatos, alIrCuenta, alIrGastos }: Props) {
  const et = ETAPAS[op.tipo];
  const i = Math.min(Math.max(fase, 1), et.length) - 1;
  const e = et[i];
  const cerrada = op.estado === "CERRADA";
  const estado: EstadoEtapa = cerrada ? "ok" : op.proceso.estado[e.k] ?? "pen";
  return <Proceso key={`${e.k}-${estado}`} op={op} i={i} estado={estado} cerrada={cerrada} alElegirFase={alElegirFase} alIrDatos={alIrDatos} alIrCuenta={alIrCuenta} alIrGastos={alIrGastos} />;
}

function Proceso({ op, i, estado, cerrada, alElegirFase, alIrDatos, alIrCuenta, alIrGastos }: { op: OperacionDetalle; i: number; estado: EstadoEtapa; cerrada: boolean; alElegirFase: (f: number) => void; alIrDatos: () => void; alIrCuenta: () => void; alIrGastos: () => void }) {
  const { puede, user } = useSession();
  const avisar = useToast();
  const confirmar = useConfirmar();
  const et = ETAPAS[op.tipo];
  // Revisión de Cumplimiento: en etapas abiertas de operaciones activas.
  const revisor = puede("documentos.aprobar") && estado !== "ok" && !cerrada && !op.inactiva && user ? user.id : null;
  const e = et[i];
  const lectura = estado === "ok" || cerrada || op.inactiva || !puede("operaciones.operar");
  // Pedimento (pago y modulación) y cierre piden además su propio permiso; el servidor lo vuelve a revisar.
  const permisoPropio = permisoEtapa(op.tipo, e.k);
  const sinPermisoEtapa = !lectura && !!permisoPropio && !puede(permisoPropio);
  const camposLectura = lectura || sinPermisoEtapa;
  // Los documentos los sube y quita quien tiene el permiso de documentos.
  const docsLectura = estado === "ok" || cerrada || op.inactiva || !puede("documentos.revisar");
  const hoy = hoyIso();

  // Lo capturado en esta etapa se guarda solo (al elegir, de inmediato; al escribir, al dejar de teclear).
  // Sugerencias al abrir: el lugar de entrega con el domicilio del cliente, y la fecha de arribo con la ETA
  // capturada en la apertura o en la nueva operación (se puede cambiar ahí mismo).
  const sugeridos = (): Record<string, string> => {
    const d = op.proceso.datos[e.k] ?? {};
    const eta = op.proceso.datos.apertura?.eta || (op.eta ? op.eta.slice(0, 10) : "");
    if (e.k === "entrega" && !d.lugar && op.cliente?.domicilio) return { lugar: op.cliente.domicilio };
    if (e.k === "arribo" && !d.fechaArribo && eta) return { fechaArribo: eta };
    return {};
  };
  const [datos, setDatos] = useState<Record<string, string>>(() => ({ ...(op.proceso.datos[e.k] ?? {}), ...sugeridos() }));
  // Lo sugerido también se guarda.
  const pendientes = useRef<Record<string, string>>(lectura ? {} : sugeridos());
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guardar = async () => {
    if (reloj.current) { clearTimeout(reloj.current); reloj.current = null; }
    const valores = pendientes.current;
    if (!Object.keys(valores).length) return true;
    pendientes.current = {};
    const r = await guardarDatosEtapaAction(op.id, e.k, valores);
    if (!r.ok) avisar(r.error, "error");
    return r.ok;
  };
  useEffect(() => () => { if (reloj.current) { clearTimeout(reloj.current); void guardar(); } },
    // Al salir de la etapa se guarda lo que quedó pendiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const cambiar = (campo: string, v: string, inmediato: boolean) => {
    setDatos((d) => ({ ...d, [campo]: v }));
    pendientes.current[campo] = campo === "ped" ? v.replace(/\D/g, "") : v;
    if (reloj.current) clearTimeout(reloj.current);
    if (inmediato) void guardar(); else reloj.current = setTimeout(() => void guardar(), 700);
  };

  // Requisitos en vivo con lo que se está capturando.
  const proc: ProcesoOp = { ...op.proceso, datos: { ...op.proceso.datos, [e.k]: datos } };
  const req = requisitos(proc, i, hoy);
  const campos = camposVisibles(proc, e);
  const cortos = campos.filter((f) => !f.ancho && !f.abajo), anchos = campos.filter((f) => f.ancho || f.abajo);
  const faltan = documentosPendientes(op.proceso);

  // El riel del menú se llena hasta la etapa actual; en tableta la etapa elegida se centra.
  const etapasRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = etapasRef.current, b = c?.querySelector<HTMLElement>('[aria-current="true"]');
    if (c && b && c.scrollWidth > c.clientWidth) c.scrollTo({ left: b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [i]);
  // Tiempo registrado por etapa: lo que tardó (completadas) o lo que lleva (la actual).
  const ahora = useAhora();
  const tiempo = (k: string, enCurso: boolean) => {
    const ini = op.etapasInicio[k], fin = op.etapasFin[k];
    if (!ini) return null;
    if (fin) return duracion(new Date(fin).getTime() - new Date(ini).getTime());
    return enCurso && ahora ? `En curso · ${duracion(ahora - new Date(ini).getTime())}` : null;
  };
  const hechas = cerrada ? et.length : et.findIndex((x) => op.proceso.estado[x.k] !== "ok");
  const linea = hechas < 0 ? et.length : hechas;

  // Número de pedimento: si aún no hay, el campo ya trae año, aduana y patente («26 16 3711 »).
  const inicioPed = op.inicioPedimento;
  const inicioEsp = inicioPed ? [inicioPed.slice(0, 2), inicioPed.slice(2, 4), inicioPed.slice(4, 8)].filter(Boolean).join(" ") + " " : "";
  const [pedPrellenado] = useState(() => !camposLectura && !datos.ped && !!inicioEsp);
  const valorDe = (f: CampoEtapa) => {
    const v = datos[f.k] ?? "";
    if (f.t !== "ped") return v;
    if (!v && pedPrellenado && !(f.k in pendientes.current)) return inicioEsp;
    const dig = v.replace(/\D/g, "");
    return v.includes(" ") || dig.length < 3 ? v : [dig.slice(0, 2), dig.slice(2, 4), dig.slice(4, 8), dig.slice(8)].filter(Boolean).join(" ");
  };
  const ayudaPed = (f: CampoEtapa) => {
    if (f.t !== "ped" || camposLectura) return null;
    const dig = valorDe(f).replace(/\D/g, "");
    if (inicioPed && dig.length >= inicioPed.length && dig.slice(0, inicioPed.length) !== inicioPed) {
      return <p className="clp-ayuda clp-pe-aviso" role="alert">El inicio no coincide con esta operación: debería ser {inicioEsp.trim()}. Revísalo antes de completar.</p>;
    }
    return null;
  };
  const campo = (f: CampoEtapa, extra?: Partial<CampoEtapa>) => {
    const g = { ...f, ...extra };
    const rel = e.k === "apertura" && f.k === "eta" ? <small className="clp-et-rel">{etaRelativa(datos.eta, hoy)}</small> : undefined;
    const req = !!f.req || (!!f.reqSi && datos[f.reqSi[0]] === f.reqSi[1]);
    return <Campo key={f.k} f={g} k={e.k} valor={valorDe(f)} lectura={camposLectura} hoy={hoy} req={req} extraEtiqueta={rel} ayuda={ayudaPed(f)}
      alCambiar={(v, inm) => cambiar(f.k, v, inm)} />;
  };

  // Importe pagado del pedimento: se compara con los impuestos de la proforma (solo avisa).
  const impuestosProforma = op.cargos.filter((c) => c.tipo === "CONTRIBUCION").reduce((a, c) => a + c.monto, 0);
  const importe = Number((datos[IMPORTE_PAGADO] ?? "").replace(/[$,\s]/g, ""));
  const avisoImporte = importe > 0 && impuestosProforma > 0
    ? Math.abs(importe - impuestosProforma) < 0.005
      ? <small className="clp-et-pf-ok"><Check aria-hidden />El importe pagado coincide con los impuestos</small>
      : <small className="clp-et-pf-aviso">⚠ El importe pagado no coincide con los impuestos ({formatoMoneda(impuestosProforma)})</small>
    : null;

  // Completar: si falta algo, el botón se sacude y avisa qué; si no, se llena de verde y la etapa se ilumina.
  const [completando, setCompletando] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const seccion = useRef<HTMLElement>(null);
  const faltaReq = req.filter((r) => !r.ok);
  const anterior = bloqueoOrden(op.proceso, e.k);
  const sacudir = () => { const b = boton.current; if (!b) return; b.classList.remove("clp-ox-sacude"); void b.offsetWidth; b.classList.add("clp-ox-sacude"); };
  const completar = async () => {
    if (completando) return;
    if (anterior) { sacudir(); avisar(anterior, "error"); return; }
    if (faltaReq.length) { sacudir(); avisar(`No se puede completar: ${faltaReq.map((r) => (r.cat ? r.t : r.t.charAt(0).toLowerCase() + r.t.slice(1))).join("; ")}.`, "error"); return; }
    if (e.k === "cierre" && !(await confirmar({ titulo: "Cerrar la operación", texto: `Se emitirá la cuenta de gastos por ${formatoMoneda(calcularCuenta(op).total)} y ${op.folio} quedará de solo lectura.`, ok: "Cerrar Operación" }))) return;
    // Como la maqueta: el botón se llena de verde y después se guarda; la etapa vuelve en solo lectura y se ilumina.
    setCompletando(true);
    const okDatos = await guardar();
    if (!movimientoReducido()) await new Promise((res) => setTimeout(res, 1250));
    marcarBrillo();
    const r = okDatos ? await completarEtapaProcesoAction(op.id, e.k) : { ok: false as const, error: "" };
    if (r.ok) {
      const sigue = etapaQueSigue({ tipo: op.tipo, estado: { ...op.proceso.estado, [e.k]: "ok" } });
      avisar(e.k === "cierre" ? `Operación ${op.folio} cerrada.` : `${e.n} completada.${sigue ? ` Sigue: ${sigue.n}.` : ""}`);
      return;
    }
    quitarBrillo();
    setCompletando(false); if (r.error) avisar(r.error, "error"); sacudir();
  };
  // Recién completada (la etapa vuelve a montarse en solo lectura): brillo verde sobre la etapa.
  const [brillo, setBrillo] = useState(false);
  useLayoutEffect(() => {
    const clave = `clp-et-ok-${op.id}-${e.k}`;
    let marcada = false;
    try { marcada = sessionStorage.getItem(clave) === "1"; if (marcada) sessionStorage.removeItem(clave); } catch { /* sin almacenamiento */ }
    if (estado === "ok" && marcada) {
      if (!movimientoReducido()) { setBrillo(true); const t = setTimeout(() => setBrillo(false), 2300); return () => clearTimeout(t); }
    }
  }, [estado, op.id, e.k]);
  const marcarBrillo = () => { try { sessionStorage.setItem(`clp-et-ok-${op.id}-${e.k}`, "1"); } catch { /* sin almacenamiento: sin brillo */ } };
  const quitarBrillo = () => { try { sessionStorage.removeItem(`clp-et-ok-${op.id}-${e.k}`); } catch { /* nada */ } };

  const reabrir = async () => {
    if (!(await confirmar({ titulo: "Reabrir la operación", texto: `${op.folio} vuelve a la etapa de cierre y se puede modificar otra vez. Queda en la bitácora.`, ok: "Reabrir Operación" }))) return;
    const r = await reabrirOperacionAction(op.id);
    avisar(r.ok ? `Operación ${op.folio} reabierta.` : r.error, r.ok ? undefined : "error");
  };
  const etiquetaBoton = e.k === "cierre" ? "Cerrar Operación" : e.k === "modulacion" && datos.resultado === "rojo" ? "Liberar y Completar Etapa" : "Completar Etapa";
  const conAnillo = req.length > 0 && e.k !== "cierre";
  const fechaFin = op.etapasFin[e.k];

  return (
    <div className="clp-pe">
      <nav className="clp-card clp-pe-nav" aria-label="Etapas del Proceso">
        <label className="clp-pe-sel">
          <span className="sr-only">Etapa del Proceso</span>
          <select value={i + 1} onChange={(ev) => alElegirFase(Number(ev.target.value))}>
            {et.map((x, j) => <option key={x.k} value={j + 1}>Etapa {j + 1} de {et.length} · {x.n}{op.proceso.estado[x.k] === "ok" || cerrada ? " ✓" : j === op.proceso.actual ? " (actual)" : ""}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </label>
        <div ref={etapasRef} className="clp-pe-etapas" style={{ "--clp-pe-avance": `${(linea / et.length) * 100}%`, "--clp-pe-frac": linea / et.length } as React.CSSProperties}>
          {et.map((x, j) => {
            const st = cerrada ? "ok" : op.proceso.estado[x.k] ?? "pen";
            const actual = !cerrada && j === op.proceso.actual;
            const fin = op.etapasFin[x.k];
            const t = tiempo(x.k, actual || st === "rec");
            return (
              <button key={x.k} type="button" aria-current={j === i} title={ETIQUETA_ESTADO_ETAPA[st]} aria-label={`${j + 1}. ${x.n}, ${st === "ok" ? "completada" : actual ? "etapa actual" : ETIQUETA_ESTADO_ETAPA[st].toLowerCase()}`} onClick={() => alElegirFase(j + 1)}>
                <span className="clp-pe-n">{j + 1}</span>
                <span className="clp-pe-nom">{x.n}{t ? <small className="clp-pe-t" title={fin ? "Tiempo de la etapa" : "Tiempo en la etapa"}>{t}</small> : null}</span>
                <span className={`clp-pe-ico ${st === "ok" ? "ok" : st === "rec" ? "rec" : actual ? "act" : ""}`} title={st === "ok" && fin ? `Completada el ${formatoFechaHora(fin)}` : undefined}>
                  {st === "ok" ? <Check aria-hidden /> : actual || st === "rec" ? <i aria-hidden /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <div className="clp-pe-pend">
          {faltan.length ? (
            <>
              <div className="clp-pe-pend-h">Faltan {faltan.length} {faltan.length === 1 ? "Documento" : "Documentos"}</div>
              <div className="clp-pe-pend-lista">
                {faltan.map((d) => (
                  <button key={`${d.etapa}-${d.cat}`} type="button" className={`clp-pe-pend-i ${d.urg ? "urg" : ""}`} onClick={() => alElegirFase(d.etapa + 1)} title={d.n}>
                    <i aria-hidden /><span>{d.n}</span><small>{d.etapa + 1}</small>
                  </button>
                ))}
              </div>
            </>
          ) : <div className="clp-pe-pend-ok"><Check aria-hidden />Documentos obligatorios completos</div>}
        </div>
      </nav>

      <section ref={seccion} className={`clp-card clp-pe-etapa clp-et ${e.especial === "proforma" ? "clp-et-proforma" : ""} ${brillo ? "clp-ox-brillo" : ""}`} aria-label={e.n} data-etapa={e.k}>
        <div className="clp-pe-h">
          <div><h3 title={e.c}>{e.n}</h3></div>
          <span className={brillo ? "clp-ox-pill-ok" : undefined}><Pill tono={TONO[estado]}>{ETIQUETA_ESTADO_ETAPA[estado]}</Pill></span>
        </div>

        <div className="clp-et-cuerpo">
          {e.k === "apertura" && !op.cliente && !lectura ? (
            <div className="clp-et-info"><span>La operación no tiene cliente. Asígnalo en <button type="button" className="clp-ox-link" onClick={alIrDatos}>Datos Generales</button> para poder completar la apertura.</span></div>
          ) : null}

          {conAnillo ? (
            <div className="clp-et-zona">
              <div className="clp-et-izq">
                {e.especial === "proforma" ? (
                  <div className="clp-et-grid pago">{cortos.map((f) => campo(f))}</div>
                ) : e.k === "glosa" ? (
                  <div className="clp-et-grid col glosa">{cortos.map((f) => campo(f, f.k === "fraccion" ? { ancho: true } : undefined))}</div>
                ) : cortos.length ? <div className="clp-et-grid col">{cortos.map((f) => campo(f))}</div> : null}
                {e.k === "apertura" ? (
                  <div className="clp-et-reg">
                    <div><small>RFC del cliente</small><span className="clp-mono">{op.cliente?.rfc ?? "—"}</span></div>
                    <div><small>Medio de transporte</small><span>{{ MARITIMO: "Marítimo", AEREO: "Aéreo", TERRESTRE: "Terrestre", FERROVIARIO: "Ferroviario" }[op.medio]}</span></div>
                    <div><small>Clave de pedimento</small><span>{op.clavePedimento ?? "—"}</span></div>
                  </div>
                ) : null}
              </div>
              <Anillo req={req} clave={`${e.k}-${estado}`} />
            </div>
          ) : campos.length ? <div className="clp-et-grid">{campos.map((f) => campo(f))}</div> : null}
          {conAnillo && anchos.length ? <div className="clp-et-grid">{anchos.map((f) => campo(f))}</div> : null}

          {e.especial === "proforma" ? <Proforma op={op} lectura={lectura} aviso={avisoImporte} /> : null}
          {e.especial === "cierre" ? <ResumenCuenta op={op} alIrCuenta={alIrCuenta} /> : null}
          <ServiciosEtapa op={op} etapa={e.k} alIrGastos={alIrGastos} />

          <DocumentosEtapa op={op} proc={proc} e={e} lectura={docsLectura} revisor={revisor} />
        </div>

        <div className={`clp-ox-acc ${lectura ? "clp-et-acc-leer" : ""}`}>
          <Observaciones valor={datos.obs ?? ""} editable={!lectura}
            alGuardar={async (t) => { setDatos((d) => ({ ...d, obs: t.trim() })); pendientes.current.obs = t.trim(); return guardar(); }} />
          <span className="flex-1" />
          {cerrada ? (
            <>
              <span className="clp-et-cerrada"><Check aria-hidden />Operación cerrada{op.cerradaEn ? ` el ${formatoFechaHora(op.cerradaEn)}` : ""}</span>
              {e.k === "cierre" && puede("pasos.reabrir") ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => void reabrir()}>Reabrir Operación</button> : null}
            </>
          ) : op.inactiva ? (
            <span className="clp-et-fin">Operación inactiva: reactívala para trabajarla.</span>
          ) : estado === "ok" ? (
            fechaFin ? <span className="clp-et-fin">Completada el {formatoFechaHora(fechaFin)}</span> : null
          ) : sinPermisoEtapa ? (
            <>
              <span className="clp-et-fin" role="note">{permisoPropio === "cuenta.emitir" ? "Solo quien emite la cuenta de gastos puede cerrar la operación." : "Solo quien valida y paga el pedimento puede capturar y completar esta etapa."}</span>
              <button type="button" className="clp-btn clp-btn-primary clp-et-completar" disabled><Check className="h-4 w-4" /><span>{etiquetaBoton}</span></button>
            </>
          ) : !lectura ? (
            <button ref={boton} type="button" className={`clp-btn clp-btn-primary clp-et-completar ${completando ? "clp-ox-completando" : ""} ${faltaReq.length || anterior ? "clp-ox-no-listo" : ""}`}
              aria-disabled={faltaReq.length || anterior ? true : undefined} onClick={() => void completar()} onAnimationEnd={(ev) => ev.currentTarget.classList.remove("clp-ox-sacude")}>
              {completando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}<span>{completando ? "Completando…" : etiquetaBoton}</span>
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
