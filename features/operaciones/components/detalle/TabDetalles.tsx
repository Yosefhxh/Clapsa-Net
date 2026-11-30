"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import { Clock, Pencil, Trash2 } from "@/shared/components/ui/iconos";
import { Avatar } from "@/shared/components/ui/Avatar";
import { Pill } from "@/shared/components/ui/Pill";
import { validarRfc } from "@/shared/utils/validaciones";
import type { ClavePedimento } from "@prisma/client";
import { useSession } from "@/features/session";
import { useAccion } from "@/shared/hooks/useAccion";
import { aInputFechaHora, formatoFecha, formatoFechaHora, formatoMoneda } from "@/shared/utils/formato";
import {
  actualizarDatosAction,
  agregarContenedorAction,
  asignarClienteAction,
  quitarContenedorAction,
} from "../../actions/operaciones-actions";
import { ETIQUETA_MEDIO, type OpcionCliente, type OperacionDetalle } from "../../types/vistas";
import { SelectorClienteImportador, ValidacionesImportador } from "../SelectorClienteImportador";
import { TipoClienteBadge } from "../etiquetas";

function AsignacionCliente({ op, opciones, alCancelar }: { op: OperacionDetalle; opciones: OpcionCliente[]; alCancelar?: () => void }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const [valor, setValor] = useState({ clienteId: op.cliente?.id ?? null, importadorId: op.importador?.id ?? null });
  const importador = opciones.find((c) => c.id === valor.importadorId);
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA";
  const sinCambios = valor.clienteId === (op.cliente?.id ?? null) && valor.importadorId === (op.importador?.id ?? null);

  return (
    <section className="clp-ox-asigna">
      <SelectorClienteImportador opciones={opciones} clienteId={valor.clienteId} importadorId={valor.importadorId} onChange={setValor} deshabilitado={!editable} />
      <div className="mt-3 flex flex-col gap-3 border-t border-linea pt-3 md:flex-row md:items-center md:justify-between">
        {importador ? <ValidacionesImportador importador={importador} /> : <span className="text-sm text-texto-tenue">Al asignar se revisan el padrón de importadores y el encargo conferido.</span>}
        {alCancelar ? <button type="button" className="clp-btn clp-btn-secondary shrink-0" onClick={alCancelar}>Cancelar</button> : null}
        {editable ? (
          <button
            type="button"
            className="clp-btn clp-btn-primary shrink-0"
            disabled={pendiente || !valor.clienteId || !valor.importadorId || sinCambios}
            onClick={() => ejecutar(() => asignarClienteAction(op.id, valor.clienteId!, valor.importadorId), (ok) => ok && alCancelar?.())}
          >
            {pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {op.cliente ? "Cambiar asignación" : "Guardar asignación"}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function DatosDespacho({ op, claves, alTerminar }: { op: OperacionDetalle; claves: ClavePedimento[]; alTerminar: () => void }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA";
  const inicial = {
    folioManual: op.folioManual ?? "",
    eta: aInputFechaHora(op.eta),
    etd: aInputFechaHora(op.etd),
    clavePedimento: op.clavePedimento ?? "",
    blGuia: op.blGuia ?? "",
    naviera: op.naviera ?? "",
    puertoOrigen: op.puertoOrigen ?? "",
    incoterm: op.incoterm ?? "",
    valorFactura: op.valorFactura?.toString() ?? "",
    monedaFactura: (op.monedaFactura as "USD" | "MXN" | "EUR") ?? "USD",
    vendedorExtranjero: op.vendedorExtranjero ?? "",
    fracciones: op.fracciones ?? "",
  };
  const [form, setForm] = useState(inicial);
  const cambio = JSON.stringify(form) !== JSON.stringify(inicial);
  const set = (k: keyof typeof inicial) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const esMar = op.medio === "MARITIMO";

  const campos: { k: keyof typeof inicial; etiqueta: string; tipo?: string; ayuda?: string }[] = [
    { k: "blGuia", etiqueta: esMar ? "BL" : "Guía" },
    { k: "naviera", etiqueta: esMar ? "Naviera" : "Transportista / aerolínea" },
    { k: "puertoOrigen", etiqueta: "Puerto de Origen" },
    { k: "incoterm", etiqueta: "Incoterm", ayuda: "EXW, FOB, CIF, DAP…" },
    { k: "eta", etiqueta: "ETA", tipo: "datetime-local" },
    { k: "etd", etiqueta: "ETD", tipo: "datetime-local" },
    { k: "vendedorExtranjero", etiqueta: op.tipo === "IMPO" ? "Vendedor extranjero" : "Comprador extranjero", ayuda: "Dato de la factura. No es un proveedor de CLAPSA." },
    { k: "fracciones", etiqueta: "Fracciones Arancelarias", ayuda: "Separadas por coma" },
    { k: "folioManual", etiqueta: "Referencia del Cliente" },
  ];

  return (
    <section className="clp-ox-editar">
      <fieldset disabled={!editable} className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="clp-label" htmlFor="dd-clave">Clave de Pedimento</label>
          <select id="dd-clave" className="clp-input" value={form.clavePedimento} onChange={set("clavePedimento")}>
            <option value="">Sin definir</option>
            {claves.filter((c) => (op.tipo === "IMPO" ? c.aplicaImpo : c.aplicaExpo)).map((c) => <option key={c.clave} value={c.clave}>{c.clave} · {c.descripcion}</option>)}
          </select>
        </div>
        {campos.map((c) => (
          <div key={c.k}>
            <label className="clp-label" htmlFor={`dd-${c.k}`}>{c.etiqueta}</label>
            <input id={`dd-${c.k}`} className="clp-input" type={c.tipo ?? "text"} value={form[c.k]} onChange={set(c.k)} maxLength={200} />
            {c.ayuda ? <p className="clp-ayuda">{c.ayuda}</p> : null}
          </div>
        ))}
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <div>
            <label className="clp-label" htmlFor="dd-valor">Valor Factura</label>
            <input id="dd-valor" className="clp-input tabular-nums" inputMode="decimal" value={form.valorFactura} onChange={set("valorFactura")} />
          </div>
          <div>
            <label className="clp-label" htmlFor="dd-moneda">Moneda</label>
            <select id="dd-moneda" className="clp-input" value={form.monedaFactura} onChange={set("monedaFactura")}>
              <option>USD</option><option>MXN</option><option>EUR</option>
            </select>
          </div>
        </div>
      </fieldset>
      {editable ? (
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => { setForm(inicial); alTerminar(); }}>Cancelar</button>
          <button type="button" className="clp-btn clp-btn-primary" disabled={!cambio || pendiente} onClick={() => ejecutar(() => actualizarDatosAction(op.id, { ...form, eta: form.eta || null, etd: form.etd || null }), (ok) => ok && alTerminar())}>
            {pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Guardar Datos
          </button>
        </div>
      ) : null}
    </section>
  );
}

function Contenedores({ op }: { op: OperacionDetalle }) {
  const { puede } = useSession();
  const { pendiente, ejecutar } = useAccion();
  const [numero, setNumero] = useState("");
  const [tipo, setTipo] = useState("40' HC");
  const [agregando, setAgregando] = useState(false);
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA";
  const n = op.contenedores.length;
  // Filas parejas: 5 = 3+2, 7 = 4+3, hasta 12 en 4×3; con más, la zona se desplaza.
  const clase = n <= 4 ? `n${n}` : n <= 6 ? "n6" : n <= 8 ? "n8" : n <= 12 ? "n12" : "nmas";

  return (
    <div className="clp-ox-grupo clp-ox-grupo-cont">
      <div className="clp-ox-grupo-h">
        <h4 className="clp-ox-sub">Contenedores{n ? <span className="clp-ox-sub-n">{n}</span> : null}</h4>
        {editable && n && !agregando ? <button type="button" className="clp-ox-link" onClick={() => setAgregando(true)}><Plus aria-hidden />Agregar Contenedor</button> : null}
      </div>
      {agregando ? (
        <form
          className="clp-ox-cont-form"
          onSubmit={(e) => { e.preventDefault(); ejecutar(() => agregarContenedorAction(op.id, numero, tipo), (ok) => { if (ok) { setNumero(""); setAgregando(false); } }); }}
        >
          <div>
            <label className="clp-label" htmlFor="cont-num">Número</label>
            <input id="cont-num" className="clp-input clp-mono w-44 uppercase" placeholder="MSKU1234565" value={numero} onChange={(e) => setNumero(e.target.value)} autoFocus />
          </div>
          <div>
            <label className="clp-label" htmlFor="cont-tipo">Tipo</label>
            <select id="cont-tipo" className="clp-input w-32" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option>20&apos; DC</option><option>40&apos; DC</option><option>40&apos; HC</option><option>40&apos; RF</option>
            </select>
          </div>
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setAgregando(false)}>Cancelar</button>
          <button type="submit" className="clp-btn clp-btn-primary" disabled={!numero.trim() || pendiente}><Plus className="h-4 w-4" /> Agregar</button>
          <p className="clp-ayuda w-full">Se valida el dígito verificador (ISO 6346).</p>
        </form>
      ) : n ? (
        <div className={`clp-ox-cont-zona ${n > 12 ? "desplaza" : ""}`}>
          <div className={`clp-ox-cont-grid ${clase}`}>
            {op.contenedores.map((c) => (
              <div key={c.id} className="clp-ox-cont-t">
                <Contenedor aria-hidden className="clp-ox-cont-ico" />
                <span className="clp-ox-cont-txt"><b className="clp-mono">{c.numero}</b><small>{c.tipo ?? "—"}</small></span>
                {editable ? (
                  <button type="button" className="clp-ox-cont-x" aria-label={`Quitar ${c.numero}`} title="Quitar" onClick={() => ejecutar(() => quitarContenedorAction(op.id, c.id))}><Trash2 aria-hidden /></button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : editable ? (
        <button type="button" className="clp-ox-cont-zona vacia" onClick={() => setAgregando(true)}>
          <Contenedor aria-hidden className="clp-ox-cont-ico" />
          <b>Agregar Contenedor</b>
          <small>Toca aquí para registrar el primero</small>
        </button>
      ) : (
        <div className="clp-ox-cont-zona vacia"><small>Sin contenedores registrados.</small></div>
      )}
    </div>
  );
}

/** Ícono de contenedor (no existe en lucide). */
function Contenedor(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 32" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="4" width="44" height="24" rx="2" /><path d="M10 9v14M16 9v14M22 9v14M28 9v14M34 9v14M40 9v14" />
    </svg>
  );
}

const Dato = ({ etiqueta, children, mono, vacio }: { etiqueta: string; children?: React.ReactNode; mono?: boolean; vacio?: boolean }) => (
  <div className="clp-ox-dato"><small>{etiqueta}</small><div className={`${mono && !vacio ? "clp-mono" : ""} ${vacio ? "clp-ox-tenue" : ""}`}>{vacio ? "—" : children}</div></div>
);

function TarjetaCliente({ op, opciones }: { op: OperacionDetalle; opciones: OpcionCliente[] }) {
  const { puede } = useSession();
  const [asignando, setAsignando] = useState(false);
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA";
  const c = op.cliente;
  const ruta = c?.tipo === "FORWARDER" ? "/clientes/forwarder" : "/clientes/directo";
  return (
    <aside className="clp-card clp-ox-card clp-ox-cli">
      <div className="clp-ox-card-h">
        <h3>Cliente</h3>
        {c ? <Pill tono="ok">Confirmado</Pill> : <Pill tono="alerta">Sin asignar</Pill>}
      </div>
      {!c || asignando ? (
        <div className="clp-ox-card-cuerpo">
          {!c ? <p className="clp-ox-nota">Asigna el cliente y el importador. El pedimento se bloquea hasta hacerlo.</p> : null}
          <AsignacionCliente key={`${c?.id}-${op.importador?.id}`} op={op} opciones={opciones} alCancelar={c ? () => setAsignando(false) : undefined} />
        </div>
      ) : (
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
              <Dato etiqueta="Importador en el Pedimento">{!op.importador || op.importador.id === c.id ? "El mismo cliente" : op.importador.razonSocial}</Dato>
            </div>
            {op.clienteResumen ? (
              <div className="clp-ox-cli-stats">
                <div><b>{op.clienteResumen.operaciones}</b><small>{op.clienteResumen.operaciones === 1 ? "operación" : "operaciones"}</small></div>
                <div><b>{op.clienteResumen.ultima ? formatoFecha(op.clienteResumen.ultima) : "—"}</b><small>última operación</small></div>
              </div>
            ) : null}
          </div>
          <div className="clp-ox-acc">
            <Link href={ruta} className="clp-ox-link">Ver Ficha del Cliente</Link>
            <span className="flex-1" />
            {editable ? <button type="button" className="clp-ox-link" onClick={() => setAsignando(true)}>Cambiar Asignación</button> : null}
          </div>
        </>
      )}
    </aside>
  );
}

export function TabDetalles({ op, opciones, claves }: { op: OperacionDetalle; opciones: OpcionCliente[]; claves: ClavePedimento[] }) {
  const { puede } = useSession();
  const [editando, setEditando] = useState(false);
  const editable = puede("operaciones.operar") && op.estado !== "CERRADA";
  // Fechas del proceso por etapas: pago (proforma o captura) y despacho (semáforo).
  const pago = op.etapasFin[op.tipo === "IMPO" ? "pago" : "captura"] ?? null, despacho = op.etapasFin.modulacion ?? null;
  const esMar = op.medio === "MARITIMO";
  return (
    <div className="clp-ox-dos">
      <section className="clp-card clp-ox-card clp-ox-dg">
        <div className="clp-ox-card-h">
          <h3>Datos Generales</h3>
          {editable && !editando ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => setEditando(true)}><Pencil className="h-4 w-4" />Editar Datos</button> : null}
        </div>
        <div className="clp-ox-card-cuerpo">
          {op.estado === "EN_ESPERA_CLIENTE" ? (
            <div className="clp-espera">
              <Clock aria-hidden />
              <div>
                <b>Operación en espera de cliente</b>
                <span>Puedes recibir y revisar documentos, clasificar y seguir el arribo. El pedimento y lo que sigue quedan bloqueados hasta asignar cliente e importador.</span>
              </div>
            </div>
          ) : null}
          {editando ? (
            <DatosDespacho key={op.eventos.length} op={op} claves={claves} alTerminar={() => setEditando(false)} />
          ) : (
            <>
              <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Operación</h4>
                <div className="clp-ox-datos">
                  <Dato etiqueta="Referencia" mono>{op.folio}</Dato>
                  <Dato etiqueta="Tipo de Operación">{op.tipo === "EXPO" ? "Exportación" : "Importación"}</Dato>
                  <Dato etiqueta="Aduana">{op.aduana}</Dato>
                  <Dato etiqueta="Estatus">{op.situacion}</Dato>
                </div>
              </div>
              <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Pedimento</h4>
                <div className="clp-ox-datos">
                  <Dato etiqueta="Número" mono vacio={!op.numeroPedimento}>{op.numeroPedimento}</Dato>
                  <Dato etiqueta="Clave" vacio={!op.clavePedimento}>{op.clavePedimento}</Dato>
                  <Dato etiqueta="Referencia del Cliente" vacio={!op.folioManual}>{op.folioManual}</Dato>
                  <Dato etiqueta="Fracciones" vacio={!op.fracciones}>{op.fracciones}</Dato>
                  <Dato etiqueta="Observaciones" vacio={!op.observaciones}>{op.observaciones}</Dato>
                </div>
              </div>
              <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Fechas</h4>
                <div className="clp-ox-datos">
                  <Dato etiqueta="Apertura">{formatoFechaHora(op.creadaEn)}</Dato>
                  <Dato etiqueta="ETA" vacio={!op.eta}>{op.eta ? formatoFecha(op.eta) : null}</Dato>
                  <Dato etiqueta="Fecha de Pago" vacio={!pago}>{pago ? formatoFecha(pago) : null}</Dato>
                  <Dato etiqueta="Fecha de Despacho" vacio={!despacho}>{despacho ? formatoFecha(despacho) : null}</Dato>
                </div>
              </div>
              <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Transporte y Responsable</h4>
                <div className="clp-ox-datos">
                  <Dato etiqueta="Medio de Transporte">{ETIQUETA_MEDIO[op.medio]}</Dato>
                  <Dato etiqueta="Ejecutivo" vacio={!op.ejecutivo}>{op.ejecutivo}</Dato>
                  <Dato etiqueta={esMar ? "BL" : "Guía"} mono vacio={!op.blGuia}>{op.blGuia}</Dato>
                  <Dato etiqueta={esMar ? "Naviera" : "Transportista"} vacio={!op.naviera}>{op.naviera}</Dato>
                </div>
              </div>
              <div className="clp-ox-grupo"><h4 className="clp-ox-sub">Embarque</h4>
                <div className="clp-ox-datos">
                  <Dato etiqueta="Puerto de Origen" vacio={!op.puertoOrigen}>{op.puertoOrigen}</Dato>
                  <Dato etiqueta="Incoterm" vacio={!op.incoterm}>{op.incoterm}</Dato>
                  <Dato etiqueta="Valor Factura" mono vacio={op.valorFactura == null}>{op.valorFactura != null ? `${formatoMoneda(op.valorFactura, op.monedaFactura)}` : null}</Dato>
                  <Dato etiqueta={op.tipo === "IMPO" ? "Vendedor Extranjero" : "Comprador Extranjero"} vacio={!op.vendedorExtranjero}>{op.vendedorExtranjero}</Dato>
                </div>
              </div>
              <Contenedores op={op} />
            </>
          )}
        </div>
      </section>
      <TarjetaCliente op={op} opciones={opciones} />
    </div>
  );
}
