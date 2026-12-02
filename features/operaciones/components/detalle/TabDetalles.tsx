"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus, X } from "lucide-react";
import { Search, Trash2 } from "@/shared/components/ui/iconos";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { validarRfc, normalizarContenedor } from "@/shared/utils/validaciones";
import { movimientoReducido } from "@/shared/utils/animacion";
import { useSession } from "@/features/session";
import { useAccion } from "@/shared/hooks/useAccion";
import { formatoFecha, formatoFechaHora } from "@/shared/utils/formato";
import { asignarClienteAction, eliminarOperacionAction, guardarContenedorAction, quitarContenedorAction } from "../../actions/operaciones-actions";
import { ETIQUETA_MEDIO, type OpcionCliente, type OperacionDetalle } from "../../types/vistas";
import { TipoClienteBadge } from "../etiquetas";

/* ---------- Contenedores (como la maqueta): el recuadro es la zona para agregar y la captura aparece ahí mismo ---------- */

const TIPOS_CONTENEDOR = ["20' DC", "40' DC", "40' HC", "40' RF", "Otro"];
const AYUDA_NUMERO = "4 letras, 6 dígitos y el dígito verificador";
const limpio = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** «26163711» → «26 16 3711» (año, aduana, patente y consecutivo). */
const espaciarPedimento = (v: string) => { const d = v.replace(/\D/g, ""); return [d.slice(0, 2), d.slice(2, 4), d.slice(4, 8), d.slice(8)].filter(Boolean).join(" "); };
const claseCuantos = (n: number) => (n <= 4 ? `n${n}` : n <= 6 ? "n6" : n <= 8 ? "n8" : n <= 12 ? "n12" : "nmas");

/** Ícono de contenedor (no existe en lucide). */
function IconoContenedor(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 32" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="4" width="44" height="24" rx="2" /><path d="M10 9v14M16 9v14M22 9v14M28 9v14M34 9v14M40 9v14" />
    </svg>
  );
}

/** Revisa el número mientras se escribe (ISO 6346): ayuda, error o «dígito verificador correcto». */
function revisarNumero(valor: string, repetido: (n: string) => boolean, final: boolean): { texto: string; tono: "" | "ok" | "mal"; valido: boolean } {
  const n = limpio(valor);
  if (!n) return final ? { texto: "Escribe el número del contenedor.", tono: "mal", valido: false } : { texto: AYUDA_NUMERO, tono: "", valido: false };
  if (n.length < 11 && !final) return { texto: AYUDA_NUMERO, tono: "", valido: false };
  const normal = normalizarContenedor(n);
  if (!normal) {
    if (!/^[A-Z]{4}\d{7}$/.test(n)) return { texto: "Formato inválido: deben ser 4 letras y 7 dígitos.", tono: "mal", valido: false };
    if (!/^[A-Z]{3}[UJZ]/.test(n)) return { texto: "La cuarta letra debe ser U, J o Z.", tono: "mal", valido: false };
    return { texto: "El dígito verificador no coincide. Revisa el número.", tono: "mal", valido: false };
  }
  if (repetido(normal)) return { texto: `${normal} ya está registrado en esta operación.`, tono: "mal", valido: false };
  return { texto: "✓ Dígito verificador correcto", tono: "ok", valido: true };
}

function Contenedores({ op }: { op: OperacionDetalle }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA" && !op.inactiva;
  const conts = op.contenedores;
  const n = conts.length;
  /** null = sin captura; "" = agregar; id = editar ese contenedor. */
  const [edita, setEdita] = useState<string | null>(null);
  const [form, setForm] = useState({ numero: "", tipo: TIPOS_CONTENEDOR[0], precinto: "" });
  const [final, setFinal] = useState(false);
  const numRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  /** Posición de cada recuadro antes de un cambio, para el reacomodo animado. */
  const antes = useRef<Map<string, DOMRect> | null>(null);
  const capturando = edita !== null;
  const revision = revisarNumero(form.numero, (x) => conts.some((c) => c.numero === x && c.id !== edita), final);

  const abrir = (id: string) => {
    const c = conts.find((x) => x.id === id);
    setForm(c ? { numero: c.numero, tipo: c.tipo ?? TIPOS_CONTENEDOR[0], precinto: c.precinto ?? "" } : { numero: "", tipo: TIPOS_CONTENEDOR[0], precinto: "" });
    setFinal(false);
    setEdita(id);
    setTimeout(() => numRef.current?.focus(), 320);
  };
  // Al cerrar se limpia el número cuando ya se desvaneció la captura (si no, se leería «ya está registrado»).
  const cerrar = () => { setEdita(null); setFinal(false); setTimeout(() => setForm((f) => ({ ...f, numero: "" })), 360); };
  const medir = () => {
    antes.current = new Map([...(gridRef.current?.querySelectorAll<HTMLElement>("[data-cont]") ?? [])].map((e) => [e.dataset.cont!, e.getBoundingClientRect()]));
  };
  const guardar = () => {
    setFinal(true);
    if (!revision.valido || pendiente) { numRef.current?.focus(); return; }
    medir();
    const id = edita || null;
    ejecutar(() => guardarContenedorAction(op.id, id, { numero: form.numero, tipo: form.tipo, precinto: form.precinto.trim() || null }), (ok) => { if (ok) cerrar(); else antes.current = null; });
  };
  const quitar = (id: string) => { medir(); ejecutar(() => quitarContenedorAction(op.id, id), (ok) => { if (!ok) antes.current = null; }); };

  // Reacomodo animado: cada recuadro se desliza y cambia de tamaño desde su lugar anterior; el nuevo aparece creciendo.
  const huella = conts.map((c) => `${c.id}:${c.numero}`).join("|");
  useLayoutEffect(() => {
    const previo = antes.current;
    antes.current = null;
    if (!previo || !gridRef.current || movimientoReducido()) return;
    gridRef.current.querySelectorAll<HTMLElement>("[data-cont]").forEach((e) => {
      const a = previo.get(e.dataset.cont!);
      if (!a) { e.animate([{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" }); return; }
      const b = e.getBoundingClientRect();
      if (!b.width) return;
      e.animate([
        { transformOrigin: "top left", transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` },
        { transformOrigin: "top left", transform: "none" },
      ], { duration: 480, easing: "cubic-bezier(.22,1,.36,1)" });
    });
  }, [huella]);

  // Esc cierra la captura.
  useEffect(() => {
    if (!capturando) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); cerrar(); } };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [capturando]);

  const zonaBoton = !n && editable && !capturando;
  return (
    <div className="clp-ox-grupo clp-ox-grupo-cont">
      <div className="clp-ox-grupo-h">
        <h4 className="clp-ox-sub">Contenedores{n ? <span className="clp-ox-sub-n">{n}</span> : null}</h4>
        {n && editable && !capturando ? <button type="button" className="clp-ox-link" onClick={() => abrir("")}><Plus aria-hidden />Agregar</button> : null}
      </div>
      <div
        className={`clp-ox-cont-zona ${n ? "" : "vacia"} ${n > 12 ? "desplaza" : ""} ${capturando ? "capturando" : ""}`}
        {...(zonaBoton ? { role: "button", tabIndex: 0, "aria-label": "Agregar contenedor", onClick: () => abrir(""), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(""); } } } : {})}
      >
        {!n ? (
          <div className="clp-ox-cont-vacio">
            <IconoContenedor aria-hidden className="clp-ox-cont-ico" />
            <b>{editable ? "Agregar contenedor" : "Sin contenedores"}</b>
            {editable ? <small>Toca aquí para registrar el primero</small> : null}
          </div>
        ) : null}
        <div ref={gridRef} className={`clp-ox-cont-grid ${claseCuantos(n)}`}>
          {conts.map((c) => (
            <div key={c.id} data-cont={c.id} className="clp-ox-cont-t"
              {...(editable ? { role: "button", tabIndex: 0, title: "Editar contenedor", onClick: () => abrir(c.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" && e.target === e.currentTarget) abrir(c.id); } } : {})}>
              <IconoContenedor aria-hidden className="clp-ox-cont-ico" />
              <span className="clp-ox-cont-txt"><b className="clp-mono">{c.numero}</b><small>{c.tipo ?? "—"}{c.precinto ? ` · ${c.precinto}` : ""}</small></span>
              {editable ? (
                <button type="button" className="clp-ox-cont-x" aria-label={`Quitar ${c.numero}`} title="Quitar contenedor" onClick={(e) => { e.stopPropagation(); quitar(c.id); }}><X aria-hidden /></button>
              ) : null}
            </div>
          ))}
        </div>
        {editable ? (
          <div className="clp-ox-cont-form-ov" aria-hidden={!capturando} inert={!capturando}>
            <form className="clp-ox-cf-in" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
              <div className="clp-ox-cf-h"><IconoContenedor aria-hidden className="clp-ox-cont-ico" /><b>{edita ? "Editar contenedor" : "Agregar contenedor"}</b></div>
              <div className="clp-ox-cf-campos">
                <div>
                  <label className="clp-label" htmlFor="cf-num">Número de contenedor <em className="clp-et-ast">*</em></label>
                  <input ref={numRef} id="cf-num" className={`clp-input clp-mono ${revision.tono === "mal" ? "mal" : ""}`} maxLength={14} autoComplete="off" placeholder="MSKU 482915-0"
                    value={form.numero} onChange={(e) => { setFinal(false); setForm({ ...form, numero: e.target.value.toUpperCase() }); }} />
                  <small className={`clp-ox-cd-msg ${revision.tono}`}>{revision.texto}</small>
                </div>
                <div>
                  <label className="clp-label" htmlFor="cf-tipo">Tipo</label>
                  <select id="cf-tipo" className="clp-input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                    {TIPOS_CONTENEDOR.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="clp-label" htmlFor="cf-prec">Precinto <span className="clp-ox-opc">Opcional</span></label>
                  <input id="cf-prec" className="clp-input" maxLength={20} autoComplete="off" value={form.precinto} onChange={(e) => setForm({ ...form, precinto: e.target.value })} />
                </div>
                <div className="clp-ox-cf-ics">
                  <button type="button" className="clp-ox-cf-ic" title="Cancelar (Esc)" aria-label="Cancelar" onClick={cerrar}><X aria-hidden /></button>
                  <button type="submit" className={`clp-ox-cf-ic ok ${revision.valido ? "" : "tenue"}`} title={edita ? "Guardar cambios (Enter)" : "Agregar (Enter)"} aria-label={edita ? "Guardar cambios" : "Agregar contenedor"}>
                    {pendiente ? <Loader2 className="animate-spin" aria-hidden /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>}
                  </button>
                </div>
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- Cliente: buscador con los recientes, o la ficha del cliente asignado ---------- */

function PanelCliente({ op, opciones }: { op: OperacionDetalle; opciones: OpcionCliente[] }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const c = op.cliente;
  // Como la maqueta: el cliente se puede elegir o cambiar hasta completar la apertura.
  const editarCliente = puede("operaciones.operar") && op.estado !== "CERRADA" && !op.inactiva && op.proceso.estado.apertura !== "ok";
  const [cambiando, setCambiando] = useState(false);
  const elegir = editarCliente && (!c || cambiando);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number | null>(c?.id ?? null);
  const [imp, setImp] = useState<number | null>(op.importador && op.importador.id !== c?.id ? op.importador.id : null);
  const activos = useMemo(() => opciones.filter((x) => x.activo), [opciones]);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t
      ? activos.filter((x) => [x.folio, x.razonSocial, x.rfc].some((v) => v.toLowerCase().includes(t))).slice(0, 8)
      : [...activos].sort((a, b) => b.id - a.id).slice(0, 5);
  }, [activos, q]);
  const elegido = opciones.find((x) => x.id === sel) ?? null;
  const esForwarder = elegido?.tipo === "FORWARDER";
  // Importador del forwarder: primero sus subclientes y luego los demás directos.
  const importadores = useMemo(() => {
    const directos = activos.filter((x) => x.tipo === "DIRECTO");
    return esForwarder ? [...directos.filter((x) => x.clientePadreId === sel), ...directos.filter((x) => x.clientePadreId !== sel)] : [];
  }, [activos, esForwarder, sel]);
  const listo = !!sel && (!esForwarder || !!imp);
  const guardar = () => {
    if (!listo) return;
    ejecutar(() => asignarClienteAction(op.id, sel!, esForwarder ? imp : sel), (ok) => { if (ok) { setCambiando(false); setQ(""); } });
  };
  const ruta = c?.tipo === "FORWARDER" ? "/clientes/forwarder" : "/clientes/directo";
  const esImpo = op.tipo === "IMPO";

  return (
    <aside className="clp-card clp-ox-card clp-ox-cli">
      <div className="clp-ox-card-h"><h3>Cliente</h3></div>
      {elegir ? (
        <>
          <div className="clp-ox-card-cuerpo clp-ox-cli-elegir">
            <label className="clp-ro-buscar"><Search aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre, RFC o folio" aria-label="Buscar cliente" /></label>
            <h4 className="clp-ox-sub">{q.trim() ? "Resultados" : "Registrados recientemente"}</h4>
            <div className="clp-ro-lista clp-ox-cli-lista" role="listbox" aria-label="Clientes">
              {lista.length ? lista.map((x) => (
                <button key={x.id} type="button" className="clp-ro-cli" role="option" aria-selected={sel === x.id} onClick={() => { setSel(x.id); setImp(null); }}>
                  <Avatar texto={x.razonSocial} />
                  <span><b>{x.razonSocial}</b><small className="clp-mono">{x.folio}</small></span>
                  <TipoClienteBadge tipo={x.tipo} />
                </button>
              )) : <div className="clp-ox-cli-sin">{q.trim() ? "Sin resultados." : "Aún no hay clientes registrados."}</div>}
            </div>
            {esForwarder ? (
              <div>
                <label className="clp-label" htmlFor="ox-imp">{esImpo ? "Importador" : "Exportador"} en el pedimento <em className="clp-et-ast">*</em></label>
                <select id="ox-imp" className="clp-input" value={imp ?? ""} onChange={(e) => setImp(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Elige al cliente final</option>
                  {importadores.map((x) => <option key={x.id} value={x.id}>{x.folio} · {x.razonSocial}</option>)}
                </select>
              </div>
            ) : null}
            <Link href="/clientes/directo" className="clp-ox-link">¿No aparece? Regístralo en Clientes</Link>
          </div>
          <div className="clp-ox-acc">
            {c ? <button type="button" className="clp-btn clp-btn-secondary" onClick={() => { setCambiando(false); setSel(c.id); setQ(""); }}>Cancelar</button> : null}
            <span className="flex-1" />
            <button type="button" className="clp-btn clp-btn-primary" disabled={!listo || pendiente} onClick={guardar}>
              {pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Guardar Cliente
            </button>
          </div>
        </>
      ) : c ? (
        <>
          <div className="clp-ox-card-cuerpo">
            <div className="clp-ox-cli-top">
              <Avatar texto={c.razonSocial} />
              <b>{c.razonSocial}</b>
              <small className="clp-mono">{c.folio}</small>
              <div className="clp-ox-cli-tags">
                <TipoClienteBadge tipo={c.tipo} />
                <span className="clp-ox-tag">Persona {validarRfc(c.rfc).persona === "FISICA" ? "física" : "moral"}</span>
              </div>
            </div>
            <div className="clp-ox-cli-datos">
              <Dato etiqueta="RFC" mono>{c.rfc}</Dato>
              <Dato etiqueta="Domicilio Fiscal" vacio={!c.domicilio}>{c.domicilio}</Dato>
              <Dato etiqueta={esImpo ? "Importador en el Pedimento" : "Exportador en el Pedimento"}>{!op.importador || op.importador.id === c.id ? "El mismo cliente" : op.importador.razonSocial}</Dato>
            </div>
            {!editarCliente ? <small className="clp-ox-tenue clp-ox-cli-nota">El cliente se fijó al completar la apertura.</small> : null}
            {op.clienteResumen ? (
              <div className="clp-ox-cli-stats" aria-label="Historial con CLAPSA">
                <div><b>{op.clienteResumen.operaciones}</b><small>{op.clienteResumen.operaciones === 1 ? "operación" : "operaciones"}</small></div>
                <div><b>{op.clienteResumen.ultima ? formatoFecha(op.clienteResumen.ultima) : "—"}</b><small>última operación</small></div>
              </div>
            ) : null}
          </div>
          <div className="clp-ox-acc">
            <Link href={ruta} className="clp-ox-link">Ver Ficha del Cliente</Link>
            <span className="flex-1" />
            {editarCliente ? <button type="button" className="clp-btn clp-btn-secondary" onClick={() => { setSel(c.id); setImp(op.importador && op.importador.id !== c.id ? op.importador.id : null); setCambiando(true); }}>Cambiar Cliente</button> : null}
          </div>
        </>
      ) : (
        <div className="clp-ox-card-cuerpo"><span className="clp-ox-tenue">Sin cliente asignado.</span></div>
      )}
    </aside>
  );
}

const Dato = ({ etiqueta, children, mono, vacio }: { etiqueta: string; children?: React.ReactNode; mono?: boolean; vacio?: boolean }) => (
  <div className="clp-ox-dato"><small>{etiqueta}</small><div className={`${mono && !vacio ? "clp-mono" : ""} ${vacio ? "clp-ox-tenue" : ""}`}>{vacio ? "—" : children}</div></div>
);

/** «Eliminar operación» al pie de Datos Generales: solo el administrador; regresa a Operaciones. */
function EliminarOperacion({ op }: { op: OperacionDetalle }) {
  const { user } = useSession();
  const router = useRouter();
  const pedirEliminar = useEliminar();
  if (user?.tipoUsuario !== "ADMIN" || op.estado === "CERRADA") return null;
  return (
    <button type="button" className="clp-ox-peligro-txt" onClick={(e) => pedirEliminar({
      ancla: e.currentTarget,
      titulo: `¿Eliminar ${op.folio}?`,
      texto: "Se borran sus etapas, documentos, pagos a terceros, cuenta de gastos y bitácora. No se puede deshacer.",
      accion: () => eliminarOperacionAction(op.id),
      mensaje: `${op.folio} se eliminó correctamente.`,
      antes: () => router.push("/operaciones"),
    })}><Trash2 aria-hidden />Eliminar Operación</button>
  );
}

export function TabDetalles({ op, opciones }: { op: OperacionDetalle; opciones: OpcionCliente[] }) {
  // Fechas del proceso por etapas: pago (proforma o captura) y despacho (semáforo).
  const pago = op.etapasFin[op.tipo === "IMPO" ? "pago" : "captura"] ?? null, despacho = op.etapasFin.modulacion ?? null;
  const esImpo = op.tipo === "IMPO";
  const conContenedores = op.medio === "MARITIMO" || op.medio === "FERROVIARIO";
  return (
    <div className="clp-ox-dos">
      <section className="clp-card clp-ox-card clp-ox-dg clp-ox-datosgen">
        <div className="clp-ox-card-h"><h3>Datos Generales</h3></div>
        <div className="clp-ox-card-cuerpo">
          <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Operación</h4>
            <div className="clp-ox-datos">
              <Dato etiqueta="Referencia" mono>{op.folio}</Dato>
              <Dato etiqueta="Tipo de Operación">{esImpo ? "Importación" : "Exportación"}</Dato>
              <Dato etiqueta="Aduana">{op.aduana}</Dato>
              <Dato etiqueta="Estatus">{op.situacion}</Dato>
            </div>
          </div>
          <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Pedimento</h4>
            <div className="clp-ox-datos">
              <div className="clp-ox-dato"><small>Número</small>{op.numeroPedimento ? <div className="clp-mono">{op.numeroPedimento}</div> : <div className="clp-ox-tenue">Se captura en {esImpo ? "Glosa" : "Captura y Pago"}</div>}</div>
              {/* Solo el inicio que ya se conoce: año, aduana y patente. */}
              <Dato etiqueta="Reservado" mono vacio={!op.inicioPedimento}>{espaciarPedimento(op.inicioPedimento ?? "")}</Dato>
              <Dato etiqueta="Clave" vacio={!op.clavePedimento}>{op.clavePedimento}</Dato>
            </div>
          </div>
          <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Fechas</h4>
            <div className="clp-ox-datos">
              <Dato etiqueta="Apertura">{formatoFechaHora(op.creadaEn)}</Dato>
              <Dato etiqueta={esImpo ? "ETA" : "Embarque Estimado"} vacio={!op.eta}>{op.eta ? formatoFecha(op.eta) : null}</Dato>
              <Dato etiqueta="Fecha de Pago" vacio={!pago}>{pago ? formatoFecha(pago) : null}</Dato>
              <Dato etiqueta="Fecha de Despacho" vacio={!despacho}>{despacho ? formatoFecha(despacho) : null}</Dato>
            </div>
          </div>
          <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Transporte y Responsable</h4>
            <div className="clp-ox-datos">
              <Dato etiqueta="Medio de Transporte">{ETIQUETA_MEDIO[op.medio]}</Dato>
              <Dato etiqueta="Ejecutivo" vacio={!op.ejecutivo}>{op.ejecutivo}</Dato>
            </div>
          </div>
          {conContenedores ? <Contenedores op={op} /> : null}
        </div>
        <div className="clp-ox-acc clp-ox-acc-izq"><EliminarOperacion op={op} /></div>
      </section>
      <PanelCliente op={op} opciones={opciones} />
    </div>
  );
}
