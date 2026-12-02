"use client";

import { useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { Pencil, Search, Trash2, Upload, FileText } from "@/shared/components/ui/iconos";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { useSession } from "@/features/session";
import { useAccion } from "@/shared/hooks/useAccion";
import { formatoMoneda } from "@/shared/utils/formato";
import { tonoAvatar } from "@/shared/utils/avatar";
import { ETIQUETA_TIPO_PROVEEDOR } from "@/features/proveedores/types";
import type { ProveedorParaGasto } from "@/features/proveedores/dal/proveedores-dal";
import { eliminarGastoAction, guardarGastoAction } from "../../actions/operaciones-actions";
import type { GastoVista, OperacionDetalle } from "../../types/vistas";

const PALETA = ["#2A48A6", "#7B9BE8", "#E0A33A", "#8C6FD1", "#4F9FC9", "#A3ADBF"];
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** «2026-11-24» → «24/11/2026» sin pasar por zona horaria (la fecha del gasto es un día, no un instante). */
const fechaCorta = (iso: string) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const claseLista = (n: number) => (n === 1 ? "g1" : n === 2 ? "g2" : n === 3 ? "g3" : n === 4 ? "g4" : n <= 6 ? "g6" : n <= 9 ? "g9" : "gmas");

const IcoRecibo = () => (
  <svg className="clp-ox-g-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h14v18l-2.5-1.6L14 21l-2-1.6L10 21l-2.5-1.6L5 21z" /><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" /></svg>
);

interface Borrador { id: string | null; proveedorId: number | null; servicio: string; monto: string; fecha: string; nota: string; notaAbierta: boolean; archivo: File | null; facturaActual: GastoVista["factura"]; quitarFactura: boolean }
const VACIO: Borrador = { id: null, proveedorId: null, servicio: "", monto: "", fecha: hoy(), nota: "", notaAbierta: false, archivo: null, facturaActual: null, quitarFactura: false };

/** «Pagos a terceros»: gastos de proveedores como tarjetas, resumen por servicio y panel para agregar o editar. */
export function TabPagosTerceros({ op, proveedores }: { op: OperacionDetalle; proveedores: ProveedorParaGasto[] }) {
  const { puede } = useSession();
  const pedirEliminar = useEliminar();
  const { pendiente, ejecutar } = useAccion();
  const [b, setB] = useState<Borrador>(VACIO);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [recien, setRecien] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const cerrada = op.estado === "CERRADA";
  const editable = !cerrada && !op.inactiva && puede("operaciones.operar");
  const gastos = op.gastos;
  const n = gastos.length;
  const total = gastos.reduce((a, g) => a + g.monto, 0);
  const conFactura = gastos.filter((g) => g.factura).length;
  const nProv = new Set(gastos.map((g) => g.proveedor.id)).size;
  const porServicio = Object.entries(gastos.reduce<Record<string, number>>((m, g) => { m[g.servicio] = (m[g.servicio] ?? 0) + g.monto; return m; }, {})).sort((x, y) => y[1] - x[1]);

  // Proveedores que sirven en la aduana de la operación.
  const disponibles = useMemo(() => proveedores.filter((p) => !p.aduanas.length || p.aduanas.includes(op.aduana)), [proveedores, op.aduana]);
  const prov = b.proveedorId != null ? proveedores.find((p) => p.id === b.proveedorId) ?? null : null;
  const provGasto = b.proveedorId != null ? gastos.find((g) => g.proveedor.id === b.proveedorId)?.proveedor ?? null : null;

  const elegirProveedor = (p: ProveedorParaGasto) => { setError(""); setB({ ...VACIO, fecha: b.fecha, proveedorId: p.id }); };
  const editar = (g: GastoVista) => { setError(""); setB({ id: g.id, proveedorId: g.proveedor.id, servicio: g.servicioClave, monto: String(g.monto), fecha: g.fecha, nota: g.nota ?? "", notaAbierta: !!g.nota, archivo: null, facturaActual: g.factura, quitarFactura: false }); };
  const cancelar = () => { setError(""); setB(VACIO); };

  // Igual que en Clientes: la cápsula abajo al centro pregunta, muestra «Eliminando…» y confirma.
  const eliminar = (g: GastoVista, ancla: HTMLElement) => pedirEliminar({
    ancla,
    titulo: `¿Eliminar ${g.servicio}?`,
    texto: `${g.proveedor.razonSocial} · ${formatoMoneda(g.monto)}. Se quita de Pagos a Terceros y de la cuenta de gastos. No se puede deshacer.`,
    accion: () => eliminarGastoAction(op.id, g.id),
    mensaje: `${g.servicio} se eliminó correctamente.`,
    despues: () => setB((actual) => (actual.id === g.id ? VACIO : actual)),
  });

  const guardar = () => {
    if (!b.proveedorId) return;
    if (!b.servicio) return setError("Elige el servicio.");
    const monto = Number(b.monto.replace(/[$,\s]/g, ""));
    if (!Number.isFinite(monto) || monto <= 0) return setError("Escribe el importe del gasto.");
    if (!b.fecha) return setError("Elige la fecha del gasto.");
    setError("");
    const fd = new FormData();
    fd.set("proveedorId", String(b.proveedorId));
    fd.set("servicio", b.servicio);
    fd.set("monto", String(monto));
    fd.set("fecha", b.fecha);
    fd.set("nota", b.nota.trim());
    if (b.archivo) fd.set("factura", b.archivo);
    if (b.quitarFactura) fd.set("quitarFactura", "1");
    ejecutar(async () => {
      const r = await guardarGastoAction(op.id, b.id, fd);
      if (!r.ok) setError(r.error);
      return r.ok ? { ...r, mensaje: b.id ? "Gasto actualizado." : "Gasto agregado." } : r;
    }, (bien) => { if (bien) { setRecien(b.id ?? "nuevo"); setB(VACIO); setTimeout(() => setRecien(null), 900); } });
  };

  const tarjeta = (g: GastoVista, i: number) => {
    const [fondo, color] = tonoAvatar(g.proveedor.razonSocial);
    const nuevo = recien === "nuevo" ? i === n - 1 : recien === g.id;
    return (
      <div key={g.id} className={`clp-ox-gc ${b.id === g.id ? "sel" : ""} ${nuevo ? "aparece" : ""}`} style={{ "--gc-bg": fondo, "--gc-fg": color } as React.CSSProperties}>
        <Avatar texto={g.proveedor.razonSocial} />
        <div className="clp-ox-gc-prov"><b>{g.proveedor.razonSocial}</b><small className="clp-mono">{g.proveedor.rfc}</small></div>
        <div className="clp-ox-gc-mid">
          <span className="clp-tag-gris">{g.servicio}</span>
          <small>{fechaCorta(g.fecha)}</small>
          {g.nota ? <span className="clp-ox-gc-nota" title={g.nota}><Pencil aria-hidden />nota</span> : null}
        </div>
        <div className="clp-ox-gc-pie">
          <div className="clp-ox-gc-fact">
            {g.factura
              ? <a className="clp-ox-gc-doc" href={g.factura.url} target="_blank" rel="noreferrer" title={g.factura.nombre}><FileText aria-hidden />Factura</a>
              : <span className="clp-pill clp-pill-alerta">Sin Factura</span>}
          </div>
          <b className="clp-ox-gc-monto clp-mono">{formatoMoneda(g.monto)}</b>
        </div>
        {editable ? (
          <span className="clp-ox-gc-acc">
            <button type="button" className="clp-ib" title="Editar gasto" aria-label="Editar gasto" onClick={() => editar(g)}><Pencil aria-hidden /></button>
            <button type="button" className="clp-ib peligro" title="Eliminar gasto" aria-label="Eliminar gasto" onClick={(e) => eliminar(g, e.currentTarget)}><Trash2 aria-hidden /></button>
          </span>
        ) : null}
      </div>
    );
  };

  const item = (p: ProveedorParaGasto) => (
    <button key={p.id} type="button" className="clp-ro-cli" onClick={() => elegirProveedor(p)}>
      <Avatar texto={p.razonSocial} />
      <span><b>{p.razonSocial}</b><small className="clp-mono">{p.rfc}</small></span>
      <span className="clp-tag-gris">{ETIQUETA_TIPO_PROVEEDOR[p.tipo]}</span>
    </button>
  );

  const listas = () => {
    const t = q.trim().toLowerCase();
    if (t) {
      const r = disponibles.filter((p) => [p.razonSocial, p.rfc, ETIQUETA_TIPO_PROVEEDOR[p.tipo], ...p.servicios.map((s) => s.nombre)].some((v) => v.toLowerCase().includes(t)));
      return <><div className="clp-ox-sub">Resultados</div><div className="clp-ro-lista clp-ox-cli-lista">{r.length ? r.slice(0, 8).map(item) : <div className="clp-ro-vacio">Sin coincidencias. Revisa el nombre o regístralo en Proveedores.</div>}</div></>;
    }
    const usadosIds = [...new Set(gastos.map((g) => g.proveedor.id))];
    const usados = usadosIds.map((id) => disponibles.find((p) => p.id === id)).filter((p): p is ProveedorParaGasto => !!p);
    const recientes = disponibles.filter((p) => !usadosIds.includes(p.id)).slice(0, 5);
    return (
      <>
        {usados.length ? <><div className="clp-ox-sub">Usados en esta Operación</div><div className="clp-ro-lista clp-ox-cli-lista">{usados.map(item)}</div></> : null}
        {recientes.length ? <><div className="clp-ox-sub">Registrados Recientemente</div><div className="clp-ro-lista clp-ox-cli-lista">{recientes.map(item)}</div></> : null}
        {!usados.length && !recientes.length ? <div className="clp-ro-vacio">No hay proveedores con servicios en {op.aduana}.</div> : null}
      </>
    );
  };

  const factura = b.archivo ? { nombre: b.archivo.name, tamano: b.archivo.size } : !b.quitarFactura && b.facturaActual ? b.facturaActual : null;
  const nombreProv = prov?.razonSocial ?? provGasto?.razonSocial ?? "";

  let panel: React.ReactNode;
  if (cerrada || !editable) {
    panel = (
      <section className="clp-card clp-ox-card clp-ox-dg">
        <div className="clp-ox-card-h"><h3>Pagos a Terceros</h3></div>
        <div className="clp-ox-card-cuerpo"><div className="clp-ox-cerrada"><Check aria-hidden />{cerrada ? "Operación cerrada: los gastos son de solo lectura." : op.inactiva ? "Operación inactiva: reactívala para registrar gastos." : "Tu rol solo permite consultar los gastos."}</div></div>
      </section>
    );
  } else if (!b.proveedorId) {
    panel = (
      <section className="clp-card clp-ox-card clp-ox-dg clp-ox-g-der">
        <div className="clp-ox-card-h"><h3>Agregar Gasto</h3></div>
        <div className="clp-ox-card-cuerpo">
          <label className="clp-ro-buscar"><Search aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre, RFC o servicio" aria-label="Buscar proveedor" /></label>
          <div className="clp-ox-prov-listas">{listas()}</div>
        </div>
        <div className="clp-ox-acc"><a className="clp-ox-link" href="/proveedores">¿No Aparece? Regístralo en Proveedores</a></div>
      </section>
    );
  } else {
    const servicios = prov?.servicios ?? [];
    panel = (
      <section className="clp-card clp-ox-card clp-ox-dg clp-ox-g-der">
        <div className="clp-ox-card-h"><h3>{b.id ? "Editar Gasto" : "Agregar Gasto"}</h3></div>
        <div className="clp-ox-card-cuerpo">
          {error ? <div className="clp-ox-err" role="alert">{error}</div> : null}
          <div className="clp-ox-cli-top clp-ox-prov-top">
            <Avatar texto={nombreProv} />
            <b>{nombreProv}</b>
            <small className="clp-mono">{prov?.rfc ?? provGasto?.rfc}</small>
            <div className="clp-ox-cli-tags">
              <span className="clp-tag-gris">{prov ? ETIQUETA_TIPO_PROVEEDOR[prov.tipo] : provGasto ? ETIQUETA_TIPO_PROVEEDOR[provGasto.tipo] : "Proveedor"}</span>
              {b.id ? null : <button type="button" className="clp-ox-link" onClick={() => setB({ ...VACIO, fecha: b.fecha })}>Cambiar</button>}
            </div>
          </div>
          <div className="clp-ox-grupo">
            <div className="clp-ox-sub">Servicio <em className="clp-ox-req-ast">*</em></div>
            <div className="clp-ox-g-servs" role="group" aria-label="Servicio">
              {servicios.length ? servicios.map((s) => (
                <button key={s.servicio} type="button" className="clp-ox-g-serv" aria-pressed={s.servicio === b.servicio}
                  onClick={() => setB({ ...b, servicio: s.servicio, monto: b.monto || (s.tarifa != null ? String(s.tarifa) : "") })}>
                  <span>{s.nombre}</span>{s.tarifa != null ? <b className="clp-mono">{formatoMoneda(s.tarifa)}</b> : null}
                </button>
              )) : <div className="clp-ro-vacio">Este proveedor ya no está disponible en {op.aduana}.</div>}
            </div>
          </div>
          <div className="clp-ox-grid">
            <div className="clp-rf"><label htmlFor="ox-g-monto">Importe (MXN) <em>*</em></label><div className="clp-rf-in"><input id="ox-g-monto" className="clp-rc-input clp-mono" inputMode="decimal" value={b.monto} placeholder="0.00" onChange={(e) => setB({ ...b, monto: e.target.value })} /></div></div>
            <div className="clp-rf"><label htmlFor="ox-g-fecha">Fecha del Gasto <em>*</em></label><div className="clp-rf-in"><input id="ox-g-fecha" type="date" className="clp-rc-input" max={hoy()} value={b.fecha} onChange={(e) => setB({ ...b, fecha: e.target.value })} /></div></div>
            <div className={`clp-rf ancho clp-ox-g-nota ${b.notaAbierta ? "abierta" : ""}`}>
              <button type="button" className="clp-ox-obs-btn" onClick={() => setB({ ...b, notaAbierta: true })}><Pencil aria-hidden /><span>{b.nota.trim() ? <>Nota · <em>«{b.nota.trim()}»</em></> : "Agregar nota"}</span></button>
              <div className="clp-rf-in clp-ox-g-nota-in"><input className="clp-rc-input" value={b.nota} maxLength={120} placeholder="Nota del gasto (opcional)" aria-label="Nota del gasto" autoFocus={b.notaAbierta && !b.nota} onChange={(e) => setB({ ...b, nota: e.target.value })} /></div>
            </div>
          </div>
          <input ref={archivo} type="file" accept=".pdf,.xml,application/pdf,text/xml,application/xml" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setB({ ...b, archivo: f, quitarFactura: false }); e.target.value = ""; }} />
          {factura ? (
            <div className="clp-ox-pil ok clp-ox-g-fact aparece">
              <FileText aria-hidden />
              <span className="clp-ox-pil-t">{factura.nombre}</span>
              <span className="clp-ox-pil-meta">{/\.xml$/i.test(factura.nombre) ? "XML" : "PDF"}{factura.tamano ? ` · ${kb(factura.tamano)}` : ""}</span>
              <span className="clp-ox-pil-accs">
                <button type="button" className="clp-ox-pil-b" title="Cambiar factura" aria-label="Cambiar factura" onClick={() => archivo.current?.click()}><Upload aria-hidden /></button>
                <button type="button" className="clp-ox-pil-b peligro" title="Quitar factura" aria-label="Quitar factura" onClick={() => setB({ ...b, archivo: null, quitarFactura: !!b.facturaActual })}><X aria-hidden /></button>
              </span>
            </div>
          ) : (
            <button type="button" className="clp-ox-pil vacia clp-ox-g-fact" aria-label="Subir factura del proveedor" onClick={() => archivo.current?.click()}>
              <span className="clp-ox-pil-ico"><Upload aria-hidden /></span>
              <span className="clp-ox-pil-t">Factura del Proveedor</span>
              <span className="clp-ox-pil-acc">Subir Archivo</span>
              <span className="clp-ox-pil-fmt">XML o PDF · 5 MB</span>
            </button>
          )}
        </div>
        <div className="clp-ox-acc">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={cancelar} disabled={pendiente}>Cancelar</button>
          <span className="flex-1" />
          <button type="button" className="clp-btn clp-btn-primary" onClick={guardar} disabled={pendiente} aria-busy={pendiente || undefined}>
            {pendiente ? <span className="clp-spin" aria-hidden /> : <Check aria-hidden />}{b.id ? "Guardar Cambios" : "Agregar Gasto"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="clp-ox-dos clp-ox-g">
      <section className="clp-card clp-ox-card clp-ox-dg">
        <div className="clp-ox-card-h"><h3>Pagos a Terceros</h3></div>
        <div className="clp-ox-card-cuerpo clp-ox-g-cuerpo">
          {n ? (
            <>
              <div className={`clp-ox-gc-lista ${claseLista(n)}`}>{gastos.map(tarjeta)}</div>
              <div className="clp-ox-g-res">
                <div className="clp-ox-sub">Resumen</div>
                <div className="clp-ox-g-stats">
                  <div><b className="clp-mono">{formatoMoneda(total)}</b><small>total pagado</small></div>
                  <div className={conFactura < n ? "alerta" : ""}><b>{conFactura} de {n}</b><small>con factura</small></div>
                  <div><b>{nProv}</b><small>{nProv === 1 ? "proveedor" : "proveedores"}</small></div>
                </div>
                <div className="clp-ox-sub">Por Servicio</div>
                <div className="clp-ox-g-barra">{porServicio.map(([sv, m], i) => <i key={sv} style={{ flex: m || 0.0001, background: PALETA[Math.min(i, PALETA.length - 1)] }} title={`${sv} · ${formatoMoneda(m)}`} />)}</div>
                <div className="clp-ox-g-ley">{porServicio.map(([sv, m], i) => <span key={sv}><i style={{ background: PALETA[Math.min(i, PALETA.length - 1)] }} />{sv} <b className="clp-mono">{formatoMoneda(m)}</b> · {total ? Math.round((m / total) * 100) : 0} %</span>)}</div>
              </div>
            </>
          ) : (
            <div className="clp-ox-g-vacio"><IcoRecibo /><b>Aún no hay gastos de proveedores</b>{editable ? <small>Elige un proveedor a la derecha para registrar el primero</small> : null}</div>
          )}
        </div>
        <div className="clp-ox-acc clp-ox-g-pie"><span className="text-texto-tenue">{n} {n === 1 ? "gasto" : "gastos"}</span><span className="flex-1" /><span className="clp-ox-g-total">Total de proveedores <b className="clp-mono">{formatoMoneda(total)}</b></span></div>
      </section>
      {panel}
    </div>
  );
}
