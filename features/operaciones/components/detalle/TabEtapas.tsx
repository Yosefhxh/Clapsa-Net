"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Loader2, MessageSquare, Plus, Send } from "lucide-react";
import { Lock, Pencil, Trash2 } from "@/shared/components/ui/iconos";
import { Pill } from "@/shared/components/ui/Pill";
import type { HitoOperativo } from "@prisma/client";
import { useSession } from "@/features/session";
import { Drawer } from "@/shared/components/ui/Drawer";
import { useAccion } from "@/shared/hooks/useAccion";
import { useToast } from "@/shared/components/ui/Toast";
import { duracionMinima, movimientoReducido } from "@/shared/utils/animacion";
import { useAhora } from "@/shared/hooks/useAhora";
import { formatoFechaHora, formatoMoneda, tituloPalabras } from "@/shared/utils/formato";
import type { ProveedorParaPaso } from "@/features/proveedores/types";
import { ETIQUETA_TIPO_PROVEEDOR } from "@/features/proveedores/types";
import type { Permiso } from "@/shared/auth/permisos";
import type { AccionPaso } from "../../domain/proceso";
import { asignarProveedorAction, cambiarPasoAction, completarEtapaAction, guardarObservacionesEtapaAction } from "../../actions/operaciones-actions";
import { DocumentosEtapa } from "./DocumentosEtapa";
import type { OperacionDetalle, PasoOperacion } from "../../types/vistas";
import { PillPaso } from "../etiquetas";
import { INFO_FASES } from "../../domain/fases-info";
import { faseDeDocumento, resumenFases } from "./resumenFases";

const PASOS_PEDIMENTO: HitoOperativo[] = ["DESPACHO_ADUANERO", "PAGO_CONTRIBUCIONES", "MODULACION"];
const PASOS_NUEVOS: HitoOperativo[] = ["CLASIFICACION", "REVALIDACION_BL", "PAGO_CONTRIBUCIONES", "MODULACION", "CUENTA_GASTOS"];

function permisoDelPaso(p: PasoOperacion): Permiso {
  if (p.clave === "CUENTA_GASTOS") return "cuenta.emitir";
  if (PASOS_PEDIMENTO.includes(p.clave)) return "pedimento.gestionar";
  return "operaciones.operar";
}

/** Tiempo restante contra el SLA para un paso en proceso. */
function Sla({ p }: { p: PasoOperacion }) {
  const ahora = useAhora();
  if (p.estado === "NO_APLICA") return <span className="text-slate-400">—</span>;
  if (!p.slaHoras) return <span className="text-texto-tenue">—</span>;
  if (p.estado === "COMPLETADO" && p.tiempoInvertido != null) {
    const enTiempo = p.tiempoInvertido <= p.slaHoras * 3600;
    return <span className={enTiempo ? "font-semibold text-green-700" : "font-semibold text-red-700"}>{enTiempo ? "En tiempo" : "Fuera de tiempo"}</span>;
  }
  if ((p.estado === "EN_PROCESO" || p.estado === "RECONOCIMIENTO") && p.fechaInicio && ahora > 0) {
    const restante = p.slaHoras - (ahora - new Date(p.fechaInicio).getTime()) / 3_600_000;
    return restante >= 0
      ? <span className="font-semibold text-green-700">Quedan {Math.floor(restante)} h <span className="font-normal text-texto-tenue">de {p.slaHoras} h</span></span>
      : <span className="font-semibold text-red-700">Vencido {Math.ceil(-restante)} h</span>;
  }
  return <span className="text-texto-tenue">{p.slaHoras} h</span>;
}

/** Observaciones de la etapa: botón que se abre en un campo de una línea. */
function Observaciones({ op, fase, valor, editable }: { op: OperacionDetalle; fase: number; valor: string | null; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const [abierta, setAbierta] = useState(false);
  const [cierre, setCierre] = useState<null | "cerrando" | "borrando">(null);
  const [entra, setEntra] = useState(false);
  const [texto, setTexto] = useState(valor ?? "");
  if (!editable) return valor ? <span className="clp-pe-obs-leer"><MessageSquare aria-hidden /><span>Observaciones: <em>{valor}</em></span></span> : null;
  /** La caja se recoge hacia la izquierda (al borrar, primero se desvanece el texto) y vuelve el botón. */
  const cerrar = (borrando = false) => {
    if (cierre) return;
    if (movimientoReducido()) { setAbierta(false); return; }
    setCierre(borrando ? "borrando" : "cerrando");
    setTimeout(() => { setAbierta(false); setCierre(null); setEntra(true); }, borrando ? 680 : 460);
  };
  const guardar = (t: string) => ejecutar(() => guardarObservacionesEtapaAction(op.id, fase, t), (ok) => ok && cerrar(t.trim() === "" && !!valor));
  if (!abierta) return (
    <button type="button" className={`clp-pe-obs-btn ${entra ? "entra" : ""}`} onAnimationEnd={() => setEntra(false)} onClick={() => setAbierta(true)}>
      <Pencil aria-hidden /><span>{valor ? <>Observaciones: <em>{valor}</em></> : "Agregar Observaciones"}</span>
    </button>
  );
  return (
    <div className={`clp-pe-obs ${cierre ? "cerrando" : ""} ${cierre === "borrando" ? "borrando" : ""}`}>
      <textarea
        className="clp-input" autoFocus maxLength={1000} placeholder="Escribe una observación de esta etapa…" value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { setTexto(valor ?? ""); cerrar(); } if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); guardar(texto); } }}
      />
      <div className="clp-pe-obs-accs">
        {valor ? <button type="button" className="borrar" aria-label="Borrar observaciones" disabled={pendiente} onClick={() => guardar("")}><Trash2 aria-hidden /></button> : null}
        <button type="button" className="ok" aria-label="Guardar observaciones" disabled={pendiente || texto.trim() === (valor ?? "")} onClick={() => guardar(texto)}>{pendiente ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}</button>
      </div>
    </div>
  );
}

interface PropsEtapas {
  op: OperacionDetalle;
  proveedores: Partial<Record<HitoOperativo, ProveedorParaPaso[]>>;
  /** Fase que se muestra (1 a 8). */
  fase: number;
  alElegirFase: (fase: number) => void;
}

export function TabEtapas({ op, proveedores, fase: faseSel, alElegirFase }: PropsEtapas) {
  const { puede } = useSession();
  const avisar = useToast();
  const { pendiente, ejecutar } = useAccion();
  const [completando, setCompletando] = useState(false);
  const [brillo, setBrillo] = useState<number | null>(null);
  const botonCompletar = useRef<HTMLButtonElement>(null);
  const etapasRef = useRef<HTMLDivElement>(null);
  // En tableta las etapas son chips en una fila: la elegida se centra si la fila se desplaza.
  useEffect(() => {
    const c = etapasRef.current, b = c?.querySelector<HTMLElement>('[aria-current="true"]');
    if (c && b && c.scrollWidth > c.clientWidth) c.scrollTo({ left: b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }, [faseSel]);
  const [pedimento, setPedimento] = useState(op.numeroPedimento ?? "");
  const [semaforo, setSemaforo] = useState<"VERDE" | "ROJO" | null>(null);
  const [provPara, setProvPara] = useState<PasoOperacion | null>(null);
  const [provElegido, setProvElegido] = useState<number | null>(null);
  const [costo, setCosto] = useState("");
  const cerrada = op.estado === "CERRADA";

  const accion = (p: PasoOperacion, a: AccionPaso, extra = {}) => ejecutar(() => cambiarPasoAction(op.id, p.id, a, extra));
  const candidatos = provPara ? (proveedores[provPara.clave] ?? []).filter((x) => !x.aduanas.length || x.aduanas.includes(op.aduana)) : [];

  const abrirProveedor = (p: PasoOperacion) => {
    const lista = (proveedores[p.clave] ?? []).filter((x) => !x.aduanas.length || x.aduanas.includes(op.aduana));
    const inicial = p.proveedor?.id ?? lista[0]?.id ?? null;
    setProvPara(p);
    setProvElegido(inicial);
    setCosto(String(p.costo ?? lista.find((x) => x.id === inicial)?.tarifa ?? ""));
  };

  /** Acciones secundarias por paso; el avance normal es «Completar Etapa». */
  const botones = (p: PasoOperacion) => {
    const puedeOperar = puede(permisoDelPaso(p));
    const reabrir = puede("pasos.reabrir");
    if (cerrada) return p.clave === "CUENTA_GASTOS" && p.estado === "COMPLETADO" && reabrir
      ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" disabled={pendiente} onClick={() => accion(p, "REABRIR")}>Reabrir Cuenta</button>
      : null;
    if (p.estado === "PENDIENTE" && puedeOperar && !PASOS_NUEVOS.includes(p.clave)) return <button type="button" className="clp-pe-mini" disabled={pendiente} onClick={() => accion(p, "NO_APLICA")}>No Aplica</button>;
    if ((p.estado === "EN_PROCESO" || p.estado === "COMPLETADO") && reabrir) return <button type="button" className="clp-pe-mini" disabled={pendiente} onClick={() => accion(p, "REABRIR")}>{p.estado === "COMPLETADO" ? "Reabrir" : "Regresar"}</button>;
    if (p.estado === "NO_APLICA" && puedeOperar) return <button type="button" className="clp-pe-mini" disabled={pendiente} onClick={() => accion(p, "ACTIVAR")}>Activar</button>;
    return null;
  };

  const faseUnoClienteOk = !!op.cliente && !!op.importador;

  // Resumen de cada etapa para el riel: hechos/total y estado.
  const resumen = resumenFases(op);
  const sel = resumen[faseSel - 1] ?? resumen[0];
  const info = INFO_FASES[op.tipo][sel.fase - 1];

  // Documentos: cada uno pertenece a la primera etapa que lo pide.
  const faseDeDoc = (tipo: string) => faseDeDocumento(op, tipo);
  const docsDeFase = op.documentos.filter((d) => faseDeDoc(d.tipo) === sel.fase);
  const faltan = op.documentos.filter((d) => d.requisito === "OBLIGATORIO" && d.estado !== "APROBADO").sort((x, y) => faseDeDoc(x.tipo) - faseDeDoc(y.tipo));

  // Requisitos para dar la etapa por completada.
  const requisitos = [
    ...(sel.fase === 1 ? [
      { ok: faseUnoClienteOk, t: "Cliente e importador asignados" },
      { ok: op.documentosObligatoriosAprobados, t: "Documentos obligatorios aprobados" },
    ] : []),
    ...sel.aplican.map((p) => ({ ok: p.estado === "COMPLETADO", t: p.nombre })),
  ];

  // Lo que pide «Completar Etapa».
  const abiertos = sel.aplican.filter((p) => p.estado !== "COMPLETADO");
  const pidePedimento = abiertos.some((p) => p.clave === "DESPACHO_ADUANERO");
  const modulacion = abiertos.find((p) => p.clave === "MODULACION");
  const pideSemaforo = modulacion != null && modulacion.estado !== "RECONOCIMIENTO";
  const cierra = abiertos.some((p) => p.clave === "CUENTA_GASTOS");
  const bloqueo = abiertos.find((p) => p.estado === "PENDIENTE" && p.bloqueo)?.bloqueo ?? null;
  const puedeCompletar = !cerrada && abiertos.length > 0 && abiertos.every((p) => puede(permisoDelPaso(p)));
  const pedLimpio = pedimento.replace(/\D/g, "");
  const listo = puedeCompletar && !bloqueo && (!pidePedimento || pedLimpio.length === 15) && (!pideSemaforo || semaforo != null);
  const etiquetaBoton = cierra ? "Emitir Cuenta y Cerrar" : modulacion?.estado === "RECONOCIMIENTO" ? "Liberar Mercancía" : "Completar Etapa";
  const falta = bloqueo
    ?? (pidePedimento && pedLimpio.length !== 15 ? "captura el número de pedimento (15 dígitos)" : null)
    ?? (pideSemaforo && semaforo == null ? "registra el resultado del semáforo" : null);
  /** Si falta algo, el botón se sacude y avisa qué; si no, se llena de verde mientras se guarda y la etapa se ilumina. */
  const sacudir = () => {
    const b = botonCompletar.current;
    if (!b) return;
    b.classList.remove("clp-ox-sacude");
    void b.offsetWidth;
    b.classList.add("clp-ox-sacude");
  };
  const completar = () => {
    if (completando) return;
    if (falta) { sacudir(); avisar(`No se puede completar: ${falta.charAt(0).toLowerCase()}${falta.slice(1).replace(/\.$/, "")}.`, "error"); return; }
    const fase = sel.fase, animar = !movimientoReducido(), resto = duracionMinima(animar ? 1250 : 0);
    if (animar) setCompletando(true);
    ejecutar(
      () => completarEtapaAction(op.id, fase, { numeroPedimento: pidePedimento ? pedimento : undefined, semaforo: pideSemaforo ? semaforo ?? undefined : undefined }),
      (ok) => {
        setTimeout(() => {
          setCompletando(false);
          if (!ok) { sacudir(); return; }
          setSemaforo(null);
          if (animar) { setBrillo(fase); setTimeout(() => setBrillo(null), 2300); }
        }, resto());
      },
    );
  };

  const elegir = (fase: number) => { setSemaforo(null); alElegirFase(fase); };
  const pct = sel.total ? sel.hechos / sel.total : 1;
  const linea = cerrada ? resumen.length : op.fase - 1;

  return (
    <div className="clp-pe">
      <nav className="clp-card clp-pe-nav" aria-label="Etapas del Proceso">
        {/* Celular: selector «Etapa N de 8» en lugar de la lista. */}
        <label className="clp-pe-sel">
          <span className="sr-only">Etapa del Proceso</span>
          <select value={sel.fase} onChange={(e) => elegir(Number(e.target.value))}>
            {resumen.map((r) => (
              <option key={r.fase} value={r.fase}>
                Etapa {r.fase} de {resumen.length} · {tituloPalabras(r.nombre)}{r.completa ? " ✓" : r.fase === op.fase && !cerrada ? " (actual)" : ""}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden />
        </label>
        <div ref={etapasRef} className="clp-pe-etapas" style={{ "--clp-pe-avance": `${(linea / resumen.length) * 100}%` } as React.CSSProperties}>
          {resumen.map((r) => (
            <button key={r.fase} type="button" aria-current={r.fase === sel.fase} title={r.estado} onClick={() => elegir(r.fase)}>
              <span className="clp-pe-n">{r.fase}</span>
              <span className="clp-pe-nom">{tituloPalabras(r.nombre)}</span>
              <span className={`clp-pe-ico ${r.completa ? "ok" : r.fase === op.fase ? "act" : r.bloqueada ? "lock" : ""}`}>
                {r.completa ? <Check aria-label="Completada" /> : r.bloqueada ? <Lock aria-label="Bloqueada" /> : r.fase === op.fase ? <i aria-label="En proceso" /> : null}
              </span>
            </button>
          ))}
        </div>
        <div className="clp-pe-pend">
          {faltan.length ? (
            <>
              <div className="clp-pe-pend-h">Faltan {faltan.length} {faltan.length === 1 ? "Documento" : "Documentos"}</div>
              <div className="clp-pe-pend-lista">
                {faltan.map((d) => (
                  <button key={d.id} type="button" className={`clp-pe-pend-i ${d.estado === "RECHAZADO" || faseDeDoc(d.tipo) <= op.fase ? "urg" : ""}`} onClick={() => elegir(faseDeDoc(d.tipo))}>
                    <i aria-hidden /><span>{d.nombre}</span><small>{faseDeDoc(d.tipo)}</small>
                  </button>
                ))}
              </div>
            </>
          ) : <div className="clp-pe-pend-ok"><Check aria-hidden />Documentos obligatorios aprobados</div>}
        </div>
      </nav>

      <section className={`clp-card clp-pe-etapa ${brillo === sel.fase ? "clp-ox-brillo" : ""}`} aria-label={`Etapa ${sel.fase}`}>
        <div className="clp-pe-h">
          <div>
            <h3>{tituloPalabras(sel.nombre)}</h3>
            <small>{info.hace}</small>
          </div>
          <span className={brillo === sel.fase ? "clp-ox-pill-ok" : undefined}><Pill tono={sel.completa ? "ok" : sel.estado === "En Proceso" ? "alerta" : sel.bloqueada ? "neutro" : "info"}>{sel.estado}</Pill></span>
        </div>

        <div className="clp-pe-cuerpo">
          <div className="clp-pe-arriba">
            <div className="clp-pe-campos">
              {sel.fase === 1 ? (
                <>
                  <h4 className="clp-ox-sub">Apertura</h4>
                  <ul className="clp-pe-pasos">
                    <li><span className={`clp-pe-dot ${faseUnoClienteOk ? "ok" : ""}`} /><div><b>Asignar cliente e importador</b><small>{faseUnoClienteOk ? `${op.cliente!.razonSocial} · importador ${op.importador!.folio}` : "Se asigna en Datos Generales."}</small></div><PillPaso estado={faseUnoClienteOk ? "COMPLETADO" : "PENDIENTE"} /></li>
                    <li><span className={`clp-pe-dot ${op.documentosObligatoriosAprobados ? "ok" : ""}`} /><div><b>Recepción y aprobación de documentos</b><small>Se completa al aprobar los documentos obligatorios de abajo.</small></div><PillPaso estado={op.documentosObligatoriosAprobados ? "COMPLETADO" : op.documentos.some((d) => d.estado !== "PENDIENTE") ? "EN_PROCESO" : "PENDIENTE"} /></li>
                  </ul>
                </>
              ) : null}
              {sel.pasos.length ? (
                <>
                  <h4 className="clp-ox-sub">Pasos de la Etapa</h4>
                  <ul className="clp-pe-pasos">
                    {sel.pasos.map((p) => (
                      <li key={p.id} className={p.estado === "NO_APLICA" ? "na" : ""}>
                        <span className={`clp-pe-dot ${p.estado === "COMPLETADO" ? "ok" : p.estado === "EN_PROCESO" || p.estado === "RECONOCIMIENTO" ? "act" : ""}`} />
                        <div>
                          <b className={PASOS_NUEVOS.includes(p.clave) ? "nuevo" : ""}>{p.nombre}</b>
                          <small>
                            {p.estado === "PENDIENTE" && p.bloqueo ? <span className="clp-pe-lock"><Lock aria-hidden />{p.bloqueo}</span> : p.fechaFin ? `Terminó ${formatoFechaHora(p.fechaFin)}` : p.fechaInicio ? `Inició ${formatoFechaHora(p.fechaInicio)}` : p.descripcion ?? "Sin iniciar"}
                            {p.estado !== "NO_APLICA" && p.slaHoras ? <> · <Sla p={p} /></> : null}
                          </small>
                        </div>
                        <div className="clp-pe-paso-der">
                          {p.esServicio && p.estado !== "NO_APLICA" ? (
                            p.proveedor ? (
                              <button type="button" className="clp-pe-prov" disabled={cerrada || !puede("operaciones.operar")} onClick={() => abrirProveedor(p)} title="Cambiar proveedor">
                                <b>{p.proveedor.razonSocial}</b><small>{p.costo != null ? formatoMoneda(p.costo) : "Sin costo"}</small>
                              </button>
                            ) : !cerrada && puede("operaciones.operar") ? (
                              <button type="button" className="clp-ox-link" onClick={() => abrirProveedor(p)}><Plus aria-hidden />Asignar Proveedor</button>
                            ) : null
                          ) : !p.esServicio && p.responsable ? <small className="clp-pe-resp">{p.responsable}</small> : null}
                          <PillPaso estado={p.estado} />
                          {botones(p)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              ) : sel.fase !== 1 ? <p className="clp-pe-nota">Esta etapa no tiene pasos activos para esta operación.</p> : null}

              {!cerrada && (pidePedimento || pideSemaforo) && puedeCompletar ? (
                <div className="clp-pe-form">
                  {pidePedimento ? (
                    <div>
                      <label className="clp-label" htmlFor="num-ped">Número de Pedimento <span className="clp-pe-ast">*</span></label>
                      <input id="num-ped" className="clp-input clp-mono" inputMode="numeric" placeholder="26 16 3711 6001850" value={pedimento} onChange={(e) => setPedimento(e.target.value)} />
                      <p className="clp-ayuda">15 dígitos: año, aduana, patente y consecutivo. Llevas {pedLimpio.length}.</p>
                    </div>
                  ) : null}
                  {pideSemaforo ? (
                    <div>
                      <span className="clp-label">Semáforo de la Modulación <span className="clp-pe-ast">*</span></span>
                      <div className="clp-pe-seg" role="radiogroup" aria-label="Semáforo">
                        <button type="button" role="radio" aria-checked={semaforo === "VERDE"} className="verde" onClick={() => setSemaforo("VERDE")}><i />Verde</button>
                        <button type="button" role="radio" aria-checked={semaforo === "ROJO"} className="rojo" onClick={() => setSemaforo("ROJO")}><i />Rojo</button>
                      </div>
                      <p className="clp-ayuda">Con rojo la mercancía pasa a reconocimiento y la etapa se completa al liberarla.</p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="clp-pe-anillo" tabIndex={0} aria-label={`Requisitos: ${sel.hechos} de ${sel.total}`}>
              <small>Requisitos</small>
              <div className="clp-pe-anillo-c">
                <svg viewBox="0 0 72 72" aria-hidden>
                  <circle cx="36" cy="36" r="30" className="fondo" />
                  <circle cx="36" cy="36" r="30" className={`valor ${pct >= 1 ? "ok" : ""}`} strokeDasharray={`${pct * 188.5} 188.5`} transform="rotate(-90 36 36)" />
                </svg>
                <b>{sel.hechos}/{sel.total}</b>
              </div>
              <ul className="clp-pe-req">
                {requisitos.map((r) => <li key={r.t} className={r.ok ? "ok" : ""}>{r.ok ? <Check aria-hidden /> : <i aria-hidden />}{r.t}</li>)}
              </ul>
            </div>
          </div>

          {docsDeFase.length ? (
            <div className="clp-ox-grupo">
              <h4 className="clp-ox-sub">Documentos de la Etapa</h4>
              <DocumentosEtapa op={op} docs={docsDeFase} />
            </div>
          ) : null}
        </div>

        <div className="clp-ox-acc">
          <Observaciones key={`${sel.fase}-${sel.pasos[0]?.observaciones ?? ""}`} op={op} fase={sel.fase} valor={sel.pasos[0]?.observaciones ?? null} editable={!cerrada && puede("operaciones.operar") && sel.pasos.length > 0} />
          <span className="flex-1" />
          {sel.completa && !completando ? (
            <span className={`clp-pe-hecha ${brillo === sel.fase ? "clp-ox-pill-ok" : ""}`}><Check aria-hidden />Etapa Completada</span>
          ) : puedeCompletar || completando ? (
            <button ref={botonCompletar} type="button" className={`clp-btn clp-btn-primary ${completando ? "clp-ox-completando" : ""} ${listo || completando ? "" : "clp-ox-no-listo"}`} disabled={pendiente && !completando} aria-disabled={!listo || undefined} title={bloqueo ?? undefined}
              onClick={completar} onAnimationEnd={(e) => e.currentTarget.classList.remove("clp-ox-sacude")}>
              {completando ? <Loader2 className="h-4 w-4 animate-spin" /> : pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : bloqueo ? <Lock className="h-4 w-4" /> : <Check className="h-4 w-4" />}<span>{completando ? "Completando…" : etiquetaBoton}</span>
            </button>
          ) : sel.fase === 1 && !abiertos.length ? <span className="clp-pe-nota">Se completa con cliente y documentos aprobados.</span> : null}
        </div>
      </section>

      <Drawer
        open={provPara != null}
        onClose={() => setProvPara(null)}
        title={`Proveedor para ${provPara?.nombre ?? ""}`}
        subtitle={`Solo aparecen proveedores que prestan este servicio en ${op.aduana}.`}
        footer={candidatos.length ? (
          <>
            {provPara?.proveedor ? <button type="button" className="clp-btn clp-btn-secondary mr-auto !text-red-700" disabled={pendiente} onClick={() => ejecutar(() => asignarProveedorAction(op.id, provPara!.id, null, null), (ok) => ok && setProvPara(null))}>Quitar Proveedor</button> : null}
            <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setProvPara(null)}>Cancelar</button>
            <button type="button" className="clp-btn clp-btn-primary" disabled={pendiente || provElegido == null}
              onClick={() => ejecutar(() => asignarProveedorAction(op.id, provPara!.id, provElegido, costo.trim() === "" ? null : Number(costo.replace(/,/g, ""))), (ok) => ok && setProvPara(null))}>
              Asignar
            </button>
          </>
        ) : undefined}
      >
        {candidatos.length === 0 ? (
          <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
            <b>Ningún proveedor presta “{provPara?.nombre}” en {op.aduana}.</b>
            <p className="mt-1">Regístralo en Proveedores y marca “{provPara?.nombre}” en Servicios que presta.</p>
            <Link href="/proveedores" className="clp-btn clp-btn-primary mt-3">Ir a Proveedores</Link>
          </div>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="clp-grupo-titulo">Proveedores que Prestan Este Servicio</legend>
              {candidatos.map((c) => (
                <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${provElegido === c.id ? "border-aduanaBlue bg-tinte" : "border-linea"}`}>
                  <input type="radio" name="proveedor" checked={provElegido === c.id} onChange={() => { setProvElegido(c.id); setCosto(String(c.tarifa ?? "")); }} className="accent-aduanaBlue" />
                  <span className="flex-1">
                    <span className="block font-semibold">{c.razonSocial}</span>
                    <span className="text-xs text-texto-tenue">{ETIQUETA_TIPO_PROVEEDOR[c.tipo]} · {c.aduanas.length ? c.aduanas.join(", ") : "Todas las aduanas"}</span>
                  </span>
                  <span className="clp-mono">{c.tarifa != null ? formatoMoneda(c.tarifa) : "Sin tarifa"}</span>
                </label>
              ))}
            </fieldset>
            <div className="mt-4">
              <label className="clp-label" htmlFor="costo-prov">Costo para esta operación (MXN)</label>
              <input id="costo-prov" className="clp-input tabular-nums" inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} />
              <p className="clp-ayuda">Viene de la tarifa base; cámbialo si este servicio costó distinto. Se suma a la cuenta de gastos.</p>
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}
