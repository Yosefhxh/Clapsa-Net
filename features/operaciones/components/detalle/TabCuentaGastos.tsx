"use client";

import { useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";
import { Download, ExternalLink, FileText, Trash2 } from "@/shared/components/ui/iconos";
import { useSession } from "@/features/session";
import { Pill } from "@/shared/components/ui/Pill";
import { useAccion } from "@/shared/hooks/useAccion";
import { useToast } from "@/shared/components/ui/Toast";
import { formatoFechaHora, formatoMoneda } from "@/shared/utils/formato";
import { agregarCargoAction, eliminarCargoAction } from "../../actions/operaciones-actions";
import type { OperacionDetalle } from "../../types/vistas";
import { descargarCuentaPdf } from "../../utils/cuentaPdf";

/**
 * Cuenta de gastos: lo que se pagó por cuenta del cliente (proveedores y contribuciones)
 * más los servicios de la agencia (honorarios y su IVA). Todo en MXN.
 */
export function calcularCuenta(op: OperacionDetalle) {
  const servicios = op.gastos.map((g) => ({ concepto: g.servicio, origen: g.proveedor.razonSocial, monto: g.monto }));
  const contribuciones = op.cargos.filter((c) => c.tipo === "CONTRIBUCION");
  const otros = op.cargos.filter((c) => c.tipo === "OTRO");
  const honorarios = op.cargos.filter((c) => c.tipo === "HONORARIO");
  const suma = (xs: { monto: number }[]) => xs.reduce((a, x) => a + x.monto, 0);
  const subtotalHonorarios = suma(honorarios);
  const iva = Math.round(subtotalHonorarios * op.agencia.ivaHonorarios * 100) / 100;
  const total = suma(servicios) + suma(contribuciones) + suma(otros) + subtotalHonorarios + iva;
  return { servicios, contribuciones, otros, honorarios, iva, total };
}

const COLORES = ["#2A48A6", "#7B9BE8", "#E0A33A", "#8C6FD1"];

/** Botón con ícono para ir a donde se captura ese importe. */
const Ir = ({ titulo, alPicar }: { titulo: string; alPicar: () => void }) => (
  <button type="button" className="clp-ox-servs-ir" title={titulo} aria-label={titulo} onClick={alPicar}><ExternalLink aria-hidden /></button>
);

/**
 * Cuenta de gastos: lo pagado por cuenta del cliente (impuestos, proveedores y otros) más los servicios de la agencia
 * (honorarios e IVA), con el resumen, la composición, el PDF y el comprobante final. Los cargos se siguen agregando aquí.
 */
export function TabCuentaGastos({ op, alIrGastos, alIrEtapa }: { op: OperacionDetalle; alIrGastos: () => void; alIrEtapa: (fase: number) => void }) {
  const { puede } = useSession();
  const avisar = useToast();
  const { pendiente, ejecutar } = useAccion();
  const [generando, setGenerando] = useState(false);
  const cuenta = calcularCuenta(op);
  const emitida = op.estado === "CERRADA";
  const editable = puede("cuenta.emitir") && !emitida;
  const [form, setForm] = useState({ tipo: "CONTRIBUCION" as "CONTRIBUCION" | "HONORARIO" | "OTRO", concepto: "", monto: "", moneda: "MXN" as "MXN" | "USD" });
  const sinHonorarios = cuenta.honorarios.length === 0 && op.agencia.honorariosBase > 0;
  const suma = (xs: { monto: number }[]) => xs.reduce((a, x) => a + x.monto, 0);
  const imp = suma(cuenta.contribuciones), prov = suma(cuenta.servicios), otros = suma(cuenta.otros), hon = suma(cuenta.honorarios);
  const gastos = imp + prov + otros, honor = hon + cuenta.iva;
  const partes: [string, number][] = [["Proveedores", prov], ["Impuestos", imp], ["Honorarios", honor], ["Otros gastos", otros]];
  const faseCierre = op.fases.length;
  // El comprobante final es la factura y cuenta de gastos que se sube en la etapa de cierre.
  const comprobante = op.archivos.find((a) => a.etapa === "cierre" && a.categoria === "cierre") ?? null;

  const quitar = (id: string) => (editable ? () => ejecutar(() => eliminarCargoAction(op.id, id)) : undefined);
  const fila = (l: string, v: number, ir?: React.ReactNode) => <div className="clp-ox-cg-f"><span>{l}</span><b className="clp-mono">{formatoMoneda(v)}</b><span className="clp-ox-cg-ir">{ir}</span></div>;
  const cargo = (c: { id: string; concepto: string; monto: number }) => {
    const q = quitar(c.id);
    return (
      <div key={c.id} className="clp-ox-cg-f det"><span>{c.concepto}</span><b className="clp-mono">{formatoMoneda(c.monto)}</b>
        <span className="clp-ox-cg-ir">{q ? <button type="button" className="clp-ib peligro" aria-label={`Quitar ${c.concepto}`} title="Quitar cargo" onClick={q} disabled={pendiente}><Trash2 aria-hidden /></button> : null}</span>
      </div>
    );
  };
  const pdf = async () => {
    setGenerando(true);
    try { await descargarCuentaPdf(op, cuenta); } catch { avisar("No se pudo generar el PDF. Intenta de nuevo.", "error"); } finally { setGenerando(false); }
  };

  return (
    <div className="clp-ox-dos clp-ox-cg-dos">
      <section className="clp-card clp-ox-card clp-ox-dg">
        <div className="clp-ox-card-h"><h3>Cuenta de Gastos</h3>{emitida ? <Pill tono="ok">Emitida</Pill> : <Pill tono="neutro">Borrador</Pill>}</div>
        <div className="clp-ox-card-cuerpo">
          <small className="text-texto-tenue clp-ox-cg-para">Para {op.cliente?.razonSocial ?? "cliente sin asignar"} · {op.folio}{op.numeroPedimento ? ` · Pedimento ${op.numeroPedimento}` : ""}</small>
          <div className="clp-ox-cg-box">
            <div className="clp-ox-sub">Gastos por Cuenta del Cliente</div>
            <div className="clp-ox-cg">
              {fila("Impuestos pagados", imp)}
              {cuenta.contribuciones.map(cargo)}
              {fila(`Gastos de proveedores (${cuenta.servicios.length})`, prov, <Ir titulo="Ver en Pagos a terceros" alPicar={alIrGastos} />)}
              {fila("Otros gastos", otros)}
              {cuenta.otros.map(cargo)}
            </div>
            <div className="clp-ox-cg-f sub"><span>Subtotal</span><b className="clp-mono">{formatoMoneda(gastos)}</b><span className="clp-ox-cg-ir" /></div>
          </div>
          <div className="clp-ox-cg-box">
            <div className="clp-ox-sub">Servicios de la Agencia</div>
            <div className="clp-ox-cg">
              {fila("Honorarios del despacho", hon)}
              {cuenta.honorarios.map(cargo)}
              {fila(`IVA ${Math.round(op.agencia.ivaHonorarios * 100)} % de honorarios`, cuenta.iva)}
            </div>
            <div className="clp-ox-cg-f sub"><span>Subtotal</span><b className="clp-mono">{formatoMoneda(honor)}</b><span className="clp-ox-cg-ir" /></div>
          </div>
        </div>
        <div className="clp-ox-acc clp-ox-g-pie clp-ox-cg-pie"><span className="clp-ox-cg-pie-l">Total de la cuenta de gastos</span><span className="flex-1" /><b className="clp-mono clp-ox-cg-total">{formatoMoneda(cuenta.total)}</b></div>
      </section>

      <section className="clp-card clp-ox-card clp-ox-dg">
        <div className="clp-ox-card-h"><h3>Resumen</h3></div>
        <div className="clp-ox-card-cuerpo clp-ox-cg-res">
          <div className="clp-ox-cg-gran"><div className="clp-ox-sub">Total</div><b className="clp-mono">{formatoMoneda(cuenta.total)}</b><small className="text-texto-tenue">{cuenta.servicios.length} {cuenta.servicios.length === 1 ? "proveedor" : "proveedores"}{op.numeroPedimento ? ` · Pedimento ${op.numeroPedimento}` : ""}</small></div>
          <div className="clp-ox-grupo">
            <div className="clp-ox-sub">Composición</div>
            <div className="clp-ox-g-barra">{cuenta.total > 0 ? partes.map(([n, v], i) => (v > 0 ? <i key={n} style={{ flex: v, background: COLORES[i] }} title={`${n} · ${formatoMoneda(v)}`} /> : null)) : <i style={{ flex: 1, background: "#E3E8F1" }} />}</div>
            <div className="clp-ox-cg-ley">{partes.map(([n, v], i) => <span key={n}><i style={{ background: COLORES[i] }} />{n}<b className="clp-mono">{formatoMoneda(v)}</b><em>{cuenta.total ? Math.round((v / cuenta.total) * 100) : 0} %</em></span>)}</div>
          </div>
          <button type="button" className="clp-btn clp-btn-secondary clp-ox-cg-pdf" onClick={pdf} disabled={generando} aria-busy={generando || undefined}>
            {generando ? <span className="clp-spin" aria-hidden /> : <Download aria-hidden />}Descargar PDF
          </button>
          <div className="clp-ox-grupo clp-ox-cg-comp-g">
            <div className="clp-ox-sub">Comprobante Final</div>
            {comprobante ? (
              <a className="clp-ox-pil ok clp-ox-cg-comp" href={comprobante.url} target="_blank" rel="noreferrer"><FileText aria-hidden /><span className="clp-ox-pil-t">{comprobante.nombre}</span><span className="clp-ox-pil-meta">{comprobante.mime.startsWith("image/") ? "Imagen" : "PDF"}</span></a>
            ) : (
              <button type="button" className="clp-ox-pil vacia clp-ox-cg-comp" onClick={() => alIrEtapa(faseCierre)}>
                <span className="clp-ox-pil-ico"><FileText aria-hidden /></span>
                <span className="clp-ox-pil-t">Se Adjunta en {op.fases[faseCierre - 1]}</span>
                <span className="clp-ox-pil-acc">Ir a la Etapa <ExternalLink aria-hidden className="clp-ox-cg-irs" /></span>
              </button>
            )}
          </div>
          {editable ? (
            <div className="clp-ox-grupo clp-ox-cg-cargo">
              <div className="clp-ox-sub">Agregar Cargo</div>
              {sinHonorarios ? (
                <button type="button" className="clp-btn clp-btn-secondary w-full" disabled={pendiente}
                  onClick={() => ejecutar(() => agregarCargoAction(op.id, { tipo: "HONORARIO", concepto: "Honorarios del agente aduanal", monto: op.agencia.honorariosBase, moneda: "MXN" }))}>
                  <Plus className="h-4 w-4" /> Honorarios base ({formatoMoneda(op.agencia.honorariosBase)})
                </button>
              ) : null}
              <form className="clp-ox-cg-form" onSubmit={(e) => { e.preventDefault(); ejecutar(() => agregarCargoAction(op.id, form), (ok) => ok && setForm((f) => ({ ...f, concepto: "", monto: "" }))); }}>
                <select aria-label="Tipo de cargo" className="clp-rc-input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as typeof form.tipo })}>
                  <option value="CONTRIBUCION">Contribución (IGI, IVA, DTA…)</option>
                  <option value="HONORARIO">Honorario</option>
                  <option value="OTRO">Otro cargo</option>
                </select>
                <input aria-label="Concepto" className="clp-rc-input" maxLength={120} value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} placeholder="Concepto, ej. IVA de importación" />
                <div className="clp-ox-cg-form-f">
                  <input aria-label="Importe (MXN)" className="clp-rc-input clp-mono" inputMode="decimal" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} placeholder="0.00" />
                  <button type="submit" className="clp-btn clp-btn-primary" disabled={pendiente || form.concepto.trim().length < 3 || !Number(form.monto)}>
                    {pendiente ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Agregar
                  </button>
                </div>
              </form>
            </div>
          ) : null}
        </div>
        <div className="clp-ox-acc">{emitida && op.cerradaEn ? <span className="clp-ox-cerrada-mini"><Check aria-hidden />Cerrada el {formatoFechaHora(op.cerradaEn)}</span> : null}</div>
      </section>
    </div>
  );
}
