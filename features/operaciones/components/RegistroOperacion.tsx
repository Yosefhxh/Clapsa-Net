"use client";

import { useMemo, useRef, useState, useTransition, type DragEvent } from "react";
import { AlertCircle, BriefcaseBusiness, Check, Plus, RefreshCw, X } from "lucide-react";
import { Clock, Search, Trash2, Upload } from "@/shared/components/ui/iconos";
import type { ClavePedimento, MedioTransporte, TipoOperacion } from "@prisma/client";
import { ETAPAS, nombreDocumento } from "../domain/etapas";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useToast } from "@/shared/components/ui/Toast";
import { PieRegistro, RegistroDividido, type EstadoBarra } from "@/shared/components/registro/RegistroDividido";
import { pesoArchivo } from "@/shared/components/registro/ConstanciaDrop";
import { crearOperacionAction, subirArchivoEtapaAction } from "../actions/operaciones-actions";
import { ETIQUETA_MEDIO, type OpcionCliente } from "../types/vistas";
import { encargoVigente } from "./SelectorClienteImportador";

interface Props {
  opciones: OpcionCliente[];
  aduanas: { clave: string; nombre: string }[];
  claves: ClavePedimento[];
  patente: string | null;
  siguienteFolio: string;
  clienteInicial?: number | null;
  /** Regresa al tablero; si se abrió, con el id para resaltar o abrir su detalle. */
  onVolver: (guardado?: { id: string; verResumen: boolean }) => void;
  /** Llega desde otra sección: su esqueleto ya hizo la entrada. */
  sinEntrada?: boolean;
}

const MAX_PDF = 5 * 1024 * 1024;
const MEDIOS = Object.keys(ETIQUETA_MEDIO) as MedioTransporte[];
const anio = () => String(new Date().getFullYear()).slice(-2);

/** Documentos de la apertura con su propia tarjeta (los mismos que pide la etapa en Proceso); el resto va en «Otros documentos». */
type Slot = "factura" | "pl" | "bl";
const apertura = (tipo: TipoOperacion) => ETAPAS[tipo][0];
function slotsDe(tipo: TipoOperacion): { tipo: Slot; obligatorio: boolean }[] {
  const e = apertura(tipo);
  return e.docs.filter((c): c is Slot => c === "factura" || c === "pl" || c === "bl").map((c) => ({ tipo: c, obligatorio: (e.reqDocs ?? []).includes(c) }));
}
/** Nombre igual al de la etapa de apertura y una descripción corta. */
function nombreTarjeta(t: Slot, medio: MedioTransporte, tipo: TipoOperacion): [string, string] {
  const nombre = nombreDocumento(t, "apertura", tipo, medio);
  if (t === "factura") return [nombre, tipo === "IMPO" ? "Del proveedor extranjero: valor, descripción e incoterm" : "De venta al comprador extranjero"];
  if (t === "pl") return [nombre, "Packing list: bultos, pesos y marcas"];
  return [nombre, medio === "MARITIMO" ? "Lo emite la naviera" : medio === "AEREO" ? "Lo emite la aerolínea o el agente de carga" : "Documento del transportista"];
}
const esPdf = (f: File) => /\.(pdf|jpe?g|png|webp)$/i.test(f.name) || ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.type);
const megas = (n: number) => (Math.ceil(n / 104857.6) / 10).toFixed(1);
/** Mensaje completo y versión corta (para la tarjeta) de un archivo que no se acepta. */
function revisarPdf(f: File): { error: string; corto: string } | null {
  if (!esPdf(f)) return { error: `${f.name} no es PDF ni imagen. Sube el documento en PDF o como imagen.`, corto: "No es PDF ni imagen" };
  if (f.size > MAX_PDF) return { error: `${f.name} pesa ${megas(f.size)} MB. El máximo es 5 MB.`, corto: `Pesa ${megas(f.size)} MB · máx. 5 MB` };
  return null;
}
type EstadoTarjeta = { archivo: File } | { error: string; corto: string };

/** Valida padrón y encargo del importador que irá en el pedimento. */
function Validaciones({ c }: { c: OpcionCliente }) {
  const padron = c.padronImportadores === true, vigente = encargoVigente(c);
  return (
    <div className="clp-ro-val">
      <span className={padron ? "ok" : ""}>{padron ? "✓" : "!"} Padrón de importadores {padron ? "activo" : c.padronImportadores === false ? "inactivo" : "sin verificar"}</span>
      <span className={vigente ? "ok" : ""}>{vigente ? "✓" : "!"} Encargo conferido {vigente ? (c.fechaVigenciaEncargo ? `vigente al ${new Date(c.fechaVigenciaEncargo).toLocaleDateString("es-MX")}` : "vigente") : "no vigente"}</span>
    </div>
  );
}

/** Nueva operación (fase 1 · apertura del expediente) en vista dividida: cliente a la izquierda, embarque a la derecha. */
export function RegistroOperacion({ opciones, aduanas, claves, patente, siguienteFolio, clienteInicial, onVolver, sinEntrada }: Props) {
  const avisar = useToast();
  const [guardando, iniciar] = useTransition();
  const archivos = useRef<HTMLInputElement>(null);
  const destino = useRef<Slot | "otros">("otros");
  const [form, setForm] = useState(() => {
    const c = opciones.find((o) => o.id === clienteInicial && o.activo);
    return {
      clienteId: c?.id ?? (null as number | null),
      importadorId: c?.tipo === "DIRECTO" ? c.id : (null as number | null),
      tipo: "IMPO" as TipoOperacion,
      medio: "MARITIMO" as MedioTransporte,
      aduana: "",
      clavePedimento: "A1",
      eta: "",
      folioManual: "",
      observaciones: "",
    };
  });
  const [buscar, setBuscar] = useState("");
  const [tarjetas, setTarjetas] = useState<Partial<Record<Slot, EstadoTarjeta>>>({});
  const [otros, setOtros] = useState<{ id: number; archivo: File }[]>([]);
  const [encima, setEncima] = useState<Slot | null>(null);
  const [verResumen, setVerResumen] = useState(false);
  const [error, setError] = useState("");

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => { setForm((f) => ({ ...f, [k]: v })); setError(""); };
  const activos = opciones.filter((o) => o.activo);
  const cliente = opciones.find((o) => o.id === form.clienteId) ?? null;
  const importador = opciones.find((o) => o.id === form.importadorId) ?? null;
  const lista = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return activos.filter((c) => !q || [c.folio, c.razonSocial, c.rfc].some((x) => x.toLowerCase().includes(q)));
  }, [activos, buscar]);
  const directos = activos.filter((c) => c.tipo === "DIRECTO");
  const subclientes = cliente?.tipo === "FORWARDER" ? directos.filter((c) => c.clientePadreId === cliente.id) : [];
  const otrosDirectos = directos.filter((c) => !subclientes.includes(c));
  const clavesValidas = claves.filter((c) => (form.tipo === "IMPO" ? c.aplicaImpo : c.aplicaExpo));
  const slots = slotsDe(form.tipo);
  const obligatorios = slots.filter((s) => s.obligatorio);
  const listos = obligatorios.filter((s) => tarjetas[s.tipo] && "archivo" in tarjetas[s.tipo]!).length;
  // La exportación no pide BL en la apertura: si se había puesto, se sube como otro documento.
  const docs: { archivo: File; categoria: string }[] = [
    ...(Object.entries(tarjetas) as [Slot, EstadoTarjeta][]).flatMap(([t, st]) => ("archivo" in st ? [{ archivo: st.archivo, categoria: slots.some((s) => s.tipo === t) ? t : "otros" }] : [])),
    ...otros.map((o) => ({ archivo: o.archivo, categoria: "otros" })),
  ];
  const aduana = aduanas.find((a) => a.nombre === form.aduana);
  const faltaImportador = cliente?.tipo === "FORWARDER" && !form.importadorId;

  const elegirCliente = (c: OpcionCliente) => {
    const quitar = form.clienteId === c.id;
    setForm((f) => ({ ...f, clienteId: quitar ? null : c.id, importadorId: quitar ? null : c.tipo === "DIRECTO" ? c.id : null }));
    setError("");
  };
  const cambiarTipo = (t: TipoOperacion) => {
    const validas = claves.filter((c) => (t === "IMPO" ? c.aplicaImpo : c.aplicaExpo));
    // La exportación no pide BL en la apertura: si ya se había subido, pasa a «Otros documentos».
    const bl = tarjetas.bl;
    if (t === "EXPO" && bl && "archivo" in bl) {
      setOtros((os) => [...os, { id: Date.now(), archivo: bl.archivo }]);
      setTarjetas((ts) => { const n = { ...ts }; delete n.bl; return n; });
    }
    setForm((f) => ({ ...f, tipo: t, clavePedimento: validas.some((c) => c.clave === f.clavePedimento) ? f.clavePedimento : validas.some((c) => c.clave === "A1") ? "A1" : "" }));
  };
  /** Un archivo a su tarjeta: si no es PDF de hasta 5 MB, la tarjeta muestra el error. */
  const ponerEnTarjeta = (t: Slot, f: File) => {
    const mal = revisarPdf(f);
    setTarjetas((ts) => ({ ...ts, [t]: mal ?? { archivo: f } }));
    setError("");
  };
  const agregarOtros = (lista: File[]) => {
    const malos = lista.map(revisarPdf).filter((m): m is { error: string; corto: string } => !!m);
    setError(malos.map((m) => m.error).join(" "));
    const nuevos = lista.filter((f) => !revisarPdf(f)).map((archivo, i) => ({ id: Date.now() + i, archivo }));
    setOtros((os) => [...os, ...nuevos]);
  };
  /** Soltar en cualquier parte del registro: a la primera tarjeta vacía; si no hay, a Otros documentos. */
  const agregarArchivos = (lista: File[]) => {
    const libre = slots.find((s) => !tarjetas[s.tipo] || !("archivo" in tarjetas[s.tipo]!));
    if (libre && lista.length) { ponerEnTarjeta(libre.tipo, lista[0]); if (lista.length > 1) agregarOtros(lista.slice(1)); return; }
    agregarOtros(lista);
  };
  const elegir = (d: Slot | "otros") => {
    destino.current = d;
    if (archivos.current) { archivos.current.multiple = d === "otros"; archivos.current.value = ""; archivos.current.click(); }
  };

  const estadoBarra: EstadoBarra = guardando
    ? { texto: "Abriendo expediente…", tono: "info", cargando: true }
    : !form.aduana ? { texto: "Falta la Aduana", tono: "neutro" }
    : faltaImportador ? { texto: "Falta el importador", tono: "alerta" }
    : !cliente ? { texto: "Quedará en espera de cliente", tono: "alerta" }
    : { texto: "Listo para abrir", tono: "ok" };

  const guardar = () => {
    if (guardando) return;
    if (!form.aduana) { setError("Elige la aduana."); document.getElementById("ro-aduana")?.focus(); return; }
    if (faltaImportador) { setError("Elige al importador que va en el pedimento."); document.getElementById("ro-importador")?.focus(); return; }
    setError("");
    iniciar(async () => {
      const r = await crearOperacionAction({ ...form, eta: form.eta || null, clavePedimento: form.clavePedimento || null, folioManual: form.folioManual || null, observaciones: form.observaciones.trim() || null });
      if (!r.ok) return setError(r.error);
      const fallidos: string[] = [];
      for (const d of docs) {
        const fd = new FormData();
        fd.set("archivo", d.archivo);
        // Los documentos iniciales quedan en la etapa de apertura con su categoría.
        const s = await subirArchivoEtapaAction(r.data.id, "apertura", d.categoria, fd);
        if (!s.ok) fallidos.push(d.archivo.name);
      }
      avisar(fallidos.length
        ? `Operación ${r.data.folio} abierta. No se pudieron subir: ${fallidos.join(", ")}; súbelos en la etapa de Apertura de Referencia.`
        : `Operación ${r.data.folio} abierta${docs.length ? ` con ${docs.length} documento${docs.length === 1 ? "" : "s"}` : ""}.`);
      onVolver({ id: r.data.id, verResumen });
    });
  };

  const caja = (valor: string, etiqueta: string, ancho?: boolean) => <div className={`clp-ro-pc ${ancho ? "ancho" : ""}`}><b className="clp-mono">{valor}</b><small>{etiqueta}</small></div>;

  return (
    <RegistroDividido
      sinEntrada={sinEntrada}
      avatar={cliente ? <Avatar key={cliente.id} texto={cliente.razonSocial} className="clp-rcf-entra" /> : <span className="clp-av clp-rcf-vacio"><BriefcaseBusiness aria-hidden /></span>}
      // El prefijo del folio sigue al tipo elegido: IMP para importación, EXP para exportación.
      folio={siguienteFolio.replace(/^[A-Z]+/, form.tipo === "IMPO" ? "IMP" : "EXP")}
      etiquetaFolio={<span className="clp-rcb-tag">{form.tipo}</span>}
      nombre={{ valor: cliente?.razonSocial ?? "", vacio: "Cliente" }}
      datos={[
        { etiqueta: "RFC", valor: cliente?.rfc ?? "", vacio: "por capturar", mono: true },
        { valor: aduana?.nombre ?? "", vacio: "Aduana" },
        { etiqueta: "Ped.", valor: aduana ? `${anio()} ${aduana.clave.slice(0, 2)} ${patente ?? "····"}` : "", vacio: "por asignar", mono: true },
      ]}
      estado={estadoBarra}
      guardando={guardando}
      etiquetaVolver="Volver a Operaciones"
      onVolver={() => onVolver()}
      alSoltarArchivo={(f) => agregarArchivos([f])}
      error={error}
      izquierda={() => (
        <div className="clp-ru-panel clp-ro-panel">
          <div className="clp-ru-h"><h3>Cliente e Importador</h3><small>Si aún no se confirma, déjalo para después: la operación queda en espera de cliente.</small></div>
          <label className="clp-ro-buscar"><Search aria-hidden /><input type="search" placeholder="Busca por folio, razón social o RFC" aria-label="Buscar Cliente" value={buscar} onChange={(e) => setBuscar(e.target.value)} /></label>
          <div className="clp-ro-lista" role="listbox" aria-label="Clientes">
            {lista.length ? lista.map((c) => (
              <button key={c.id} type="button" className="clp-ro-cli" role="option" aria-selected={form.clienteId === c.id} onClick={() => elegirCliente(c)}>
                <Avatar texto={c.razonSocial} />
                <span><b>{c.razonSocial}</b><small className="clp-mono">{c.folio}</small></span>
                <span className={`clp-tipo-cli clp-tipo-cli-${c.tipo.toLowerCase()}`}>{c.tipo === "DIRECTO" ? "Directo" : "Forwarder"}</span>
              </button>
            )) : <div className="clp-ro-vacio">{activos.length ? "Sin coincidencias." : "Aún no hay clientes activos."} Registra al cliente en Clientes.</div>}
          </div>
          <div className="clp-ro-imp">
            {!cliente ? (
              <div className="clp-ro-espera"><Clock aria-hidden /><span>Sin cliente: la operación quedará <b>En espera de cliente</b> y el pedimento se bloquea hasta asignarlo.</span></div>
            ) : cliente.tipo === "DIRECTO" ? (
              <>
                <div className="clp-ro-imp-h">Importador en el pedimento</div>
                <div className="clp-ro-imp-v">{cliente.razonSocial}<small>Es cliente directo: él mismo es el importador.</small></div>
                <Validaciones c={cliente} />
              </>
            ) : (
              <>
                <label className="clp-ro-imp-h" htmlFor="ro-importador">Importador en el Pedimento <em>*</em></label>
                <div className="clp-rf-in">
                  <select id="ro-importador" className="clp-rc-input" value={form.importadorId ?? ""} onChange={(e) => set("importadorId", e.target.value ? Number(e.target.value) : null)}>
                    <option value="">Elige al importador final</option>
                    {subclientes.length ? <optgroup label={`Clientes de ${cliente.razonSocial}`}>{subclientes.map((c) => <option key={c.id} value={c.id}>{c.folio} - {c.razonSocial}</option>)}</optgroup> : null}
                    <optgroup label="Clientes Directos">{otrosDirectos.map((c) => <option key={c.id} value={c.id}>{c.folio} - {c.razonSocial}</option>)}</optgroup>
                  </select>
                </div>
                {importador ? <Validaciones c={importador} /> : <small className="clp-ro-nota">Es forwarder: elige al importador final que va en el pedimento.</small>}
              </>
            )}
          </div>
        </div>
      )}
    >
      <div className="clp-rc-card clp-ro-embarque">
        <div className="clp-rc-card-h"><h3>Embarque</h3></div>
        <div className="clp-rc-grid">
          <div className="clp-rf">
            <label>Tipo de Operación <em>*</em></label>
            <div className="clp-rc-seg" role="group" aria-label="Tipo de Operación">
              {(["IMPO", "EXPO"] as const).map((t) => <button key={t} type="button" aria-pressed={form.tipo === t} onClick={() => cambiarTipo(t)}>{t === "IMPO" ? "Importación" : "Exportación"}</button>)}
            </div>
          </div>
          <div className="clp-rf">
            <label>Medio de Transporte <em>*</em></label>
            <div className="clp-rc-seg clp-ro-medios" role="group" aria-label="Medio de Transporte">
              {MEDIOS.map((m) => <button key={m} type="button" aria-pressed={form.medio === m} onClick={() => set("medio", m)}>{ETIQUETA_MEDIO[m]}</button>)}
            </div>
          </div>
          <div className="clp-rf">
            <label htmlFor="ro-aduana">Aduana <em>*</em></label>
            <div className="clp-rf-in">
              <select id="ro-aduana" className="clp-rc-input" value={form.aduana} onChange={(e) => set("aduana", e.target.value)}>
                <option value="">Elige la aduana</option>
                {aduanas.map((a) => <option key={a.clave} value={a.nombre}>{a.clave} · {a.nombre}</option>)}
              </select>
            </div>
          </div>
          <div className="clp-rf">
            <label htmlFor="ro-clave">Clave de Pedimento</label>
            <div className="clp-rf-in">
              <select id="ro-clave" className="clp-rc-input" value={form.clavePedimento} onChange={(e) => set("clavePedimento", e.target.value)}>
                <option value="">Sin definir</option>
                {clavesValidas.map((c) => <option key={c.clave} value={c.clave}>{c.clave} · {c.descripcion}</option>)}
              </select>
            </div>
          </div>
          <div className="clp-rf">
            <label htmlFor="ro-eta">{form.tipo === "IMPO" ? "ETA (Arribo)" : "ETA a Puerto"}</label>
            <div className="clp-rf-in"><input id="ro-eta" type="datetime-local" className="clp-rc-input" value={form.eta} onChange={(e) => set("eta", e.target.value)} /></div>
          </div>
          <div className="clp-rf">
            <label htmlFor="ro-ref">Referencia del Cliente <span className="clp-rf-opc">Opcional</span></label>
            <div className="clp-rf-in"><input id="ro-ref" className="clp-rc-input" maxLength={60} placeholder="Orden de compra, embarque…" value={form.folioManual} onChange={(e) => set("folioManual", e.target.value)} /></div>
          </div>
          <div className="clp-rf ancho">
            <label htmlFor="ro-obs">Observaciones <span className="clp-rf-opc">Opcional</span></label>
            <div className="clp-rf-in"><textarea id="ro-obs" className="clp-rc-input clp-ro-obs" maxLength={1000} rows={3} placeholder="Instrucciones del cliente o datos del embarque" value={form.observaciones} onChange={(e) => set("observaciones", e.target.value)} /></div>
          </div>
        </div>
      </div>

      <div className="clp-rc-card clp-ro-pedimento">
        <div className="clp-rc-card-h"><h3>Pedimento y Expediente</h3><span className="clp-ro-patente">{patente ? `Patente ${patente}` : "Sin patente en Configuración"}</span></div>
        <div className="clp-ro-ped">
          <div className={`clp-ro-pcs ${aduana ? "" : "vacio"}`} key={aduana?.clave ?? "sin"}>
            {caja(anio(), "Año")}
            {caja(aduana ? aduana.clave.slice(0, 2) : "··", "Aduana")}
            {/* Empieza solo con el año; al escoger la aduana se rellenan la aduana y la patente. */}
            {caja(aduana && patente ? patente : "····", "Patente")}
            {caja("·······", "Consecutivo", true)}
          </div>
          <small className="clp-ro-nota">{aduana ? "El consecutivo se captura al validar el pedimento en la fase 5 · Pedimento." : "Elige la aduana para ver el inicio del número de pedimento."}{cliente ? "" : " Podrá validarse cuando la operación tenga cliente."}</small>
        </div>
        <div className="clp-ri" aria-label="Documentos Iniciales">
          <div className="clp-ri-h">
            <div><b>Documentos iniciales</b>{obligatorios.length ? <span className={`clp-ri-pill ${listos === obligatorios.length ? "ok" : listos ? "parcial" : ""}`} title="Puedes abrir el expediente sin ellos; se piden para completar la apertura.">{listos} de {obligatorios.length} obligatorio{obligatorios.length === 1 ? "" : "s"}</span> : null}</div>
            <div className="clp-ri-der"><span className="clp-ri-ley"><span className="clp-ri-ast">*</span> Obligatorio · PDF o Imagen · 5 MB</span><span className={`clp-ri-tipo ${form.tipo === "EXPO" ? "expo" : ""}`}>{form.tipo === "IMPO" ? "Importación" : "Exportación"} · {ETIQUETA_MEDIO[form.medio]}</span></div>
          </div>
          <div className="clp-ri-grid">
            {slots.map((s) => {
              const st = tarjetas[s.tipo], [nombre, detalle] = nombreTarjeta(s.tipo, form.medio, form.tipo);
              const lleno = st && "archivo" in st ? st.archivo : null, mal = st && "error" in st ? st : null;
              const clase = `clp-ri-t ${lleno ? "ok" : mal ? "mal" : "vacio"} ${s.obligatorio ? "" : "si"} ${encima === s.tipo ? "encima" : ""}`;
              const arrastre = {
                onDragOver: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setEncima(s.tipo); },
                onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(null); },
                onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setEncima(null); const f = e.dataTransfer.files[0]; if (f) ponerEnTarjeta(s.tipo, f); },
              };
              const nom = <span className="clp-ri-nom">{nombre}{s.obligatorio ? <> <span className="clp-ri-ast">*</span></> : null}</span>;
              const soltar = <span className="clp-ri-soltar">Suelta para subir</span>;
              if (lleno) return (
                <div key={s.tipo} className={clase} title={`${detalle} · suelta otro archivo para reemplazarlo`} {...arrastre}>
                  <span className="clp-ri-esq">
                    <button type="button" title="Cambiar Archivo" aria-label={`Cambiar ${nombre}`} onClick={() => elegir(s.tipo)}><RefreshCw aria-hidden /></button>
                    <button type="button" className="peligro" title="Quitar Archivo" aria-label={`Quitar ${nombre}`} onClick={() => setTarjetas((ts) => { const n = { ...ts }; delete n[s.tipo]; return n; })}><Trash2 aria-hidden /></button>
                  </span>
                  <span className="clp-ri-circ"><Check aria-hidden /></span>{nom}
                  <span className="clp-ri-meta" title={lleno.name}>{lleno.name} · {pesoArchivo(lleno.size)}</span>{soltar}
                </div>
              );
              return (
                <button key={s.tipo} type="button" className={clase} title={`${detalle} · PDF o Imagen de máximo 5 MB`} aria-label={`${mal ? "Elegir otro archivo para" : "Subir"} ${nombre}`} onClick={() => elegir(s.tipo)} {...arrastre}>
                  <span className="clp-ri-circ">{mal ? <AlertCircle aria-hidden /> : <Upload aria-hidden />}</span>{nom}
                  {mal ? <span className="clp-ri-meta" title={mal.error}>{mal.corto} · <span className="az">Elegir otro</span></span>
                    : s.obligatorio ? <span className="clp-ri-meta"><span className="az">Sube el archivo</span> o arrástralo</span>
                    : <span className="clp-ri-meta">Opcional · <span className="az">Sube el archivo</span></span>}
                  {soltar}
                </button>
              );
            })}
          </div>
          <div className="clp-ri-otros">
            <b>Otros Documentos <span className="clp-rf-opc">Opcional</span></b>
            <div className="clp-ri-lista">
              {otros.length ? otros.map((o) => (
                <span key={o.id} className="ch" title={o.archivo.name}>
                  <em>{o.archivo.name}</em>
                  <button type="button" aria-label={`Quitar ${o.archivo.name}`} onClick={() => setOtros((os) => os.filter((x) => x.id !== o.id))}><X aria-hidden /></button>
                </span>
              )) : <span className="clp-ri-vacio">Certificado de origen, permisos, hojas técnicas u otro documento</span>}
            </div>
            <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => elegir("otros")}><Plus className="h-4 w-4" />Agregar</button>
          </div>
          <input ref={archivos} type="file" accept="application/pdf,.pdf,image/jpeg,image/png,image/webp" hidden onChange={(e) => {
            const lista = [...(e.target.files ?? [])]; e.target.value = "";
            if (!lista.length) return;
            if (destino.current === "otros") agregarOtros(lista); else ponerEnTarjeta(destino.current, lista[0]);
          }} />
        </div>
        <PieRegistro>
          <label className="clp-rc-crear-op"><input type="checkbox" checked={verResumen} onChange={(e) => setVerResumen(e.target.checked)} disabled={guardando} /> Ver el resumen de la operación al abrir</label>
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => onVolver()} disabled={guardando}>Cancelar</button>
          <button type="button" className="clp-btn clp-btn-primary" onClick={guardar} disabled={guardando} aria-busy={guardando || undefined}>
            {guardando ? <span className="clp-rd-spin clp-rd-spin-blanco" aria-hidden /> : <Check className="h-4 w-4" />}
            {guardando ? "Abriendo…" : "Abrir expediente"}
          </button>
        </PieRegistro>
      </div>
    </RegistroDividido>
  );
}
