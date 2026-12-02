"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Download, ExternalLink, FileText } from "@/shared/components/ui/iconos";
import { Pill } from "@/shared/components/ui/Pill";
import { useToast } from "@/shared/components/ui/Toast";
import { formatoFechaHora, formatoMoneda } from "@/shared/utils/formato";
import { ETAPAS } from "../../domain/etapas";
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
 * (honorarios e IVA), con el resumen, la composición, el PDF y el comprobante final. Los conceptos se capturan en la proforma.
 */
export function TabCuentaGastos({ op, alIrGastos, alIrEtapa }: { op: OperacionDetalle; alIrGastos: () => void; alIrEtapa: (fase: number) => void }) {
  const avisar = useToast();
  const [generando, setGenerando] = useState(false);
  const cuenta = calcularCuenta(op);
  const emitida = op.estado === "CERRADA";
  const suma = (xs: { monto: number }[]) => xs.reduce((a, x) => a + x.monto, 0);
  const imp = suma(cuenta.contribuciones), prov = suma(cuenta.servicios), otros = suma(cuenta.otros), hon = suma(cuenta.honorarios);
  const gastos = imp + prov + otros, honor = hon + cuenta.iva;
  const partes: [string, number][] = [["Proveedores", prov], ["Impuestos", imp], ["Honorarios", honor], ["Otros gastos", otros]];
  const faseCierre = op.fases.length;
  // Proveedores distintos (un proveedor puede dar varios servicios).
  const nProv = new Set(op.gastos.map((g) => g.proveedor.id)).size;
  // Impuestos y honorarios se capturan en la proforma (Proforma y Pago; en exportación, Captura y Pago).
  const fasePago = ETAPAS[op.tipo].findIndex((e) => e.especial === "proforma") + 1;
  const irProforma = <Ir titulo={`Ver en ${op.fases[fasePago - 1]}`} alPicar={() => alIrEtapa(fasePago)} />;
  // El comprobante final es la factura y cuenta de gastos que se sube en la etapa de cierre.
  const comprobante = op.archivos.find((a) => a.etapa === "cierre" && a.categoria === "cierre") ?? null;

  const fila = (l: string, v: number, ir?: React.ReactNode) => <div className="clp-ox-cg-f"><span>{l}</span><b className="clp-mono">{formatoMoneda(v)}</b><span className="clp-ox-cg-ir">{ir}</span></div>;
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
              {fila("Impuestos pagados", imp, irProforma)}
              {fila(`Gastos de proveedores (${cuenta.servicios.length})`, prov, <Ir titulo="Ver en Pagos a Terceros" alPicar={alIrGastos} />)}
              {fila("Otros gastos", otros)}
            </div>
            <div className="clp-ox-cg-f sub"><span>Subtotal</span><b className="clp-mono">{formatoMoneda(gastos)}</b><span className="clp-ox-cg-ir" /></div>
          </div>
          <div className="clp-ox-cg-box">
            <div className="clp-ox-sub">Servicios de la Agencia</div>
            <div className="clp-ox-cg">
              {fila("Honorarios del despacho", hon, irProforma)}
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
          <div className="clp-ox-cg-gran"><div className="clp-ox-sub">Total</div><b className="clp-mono">{formatoMoneda(cuenta.total)}</b><small className="text-texto-tenue">{nProv} {nProv === 1 ? "proveedor" : "proveedores"}{op.numeroPedimento ? ` · Pedimento ${op.numeroPedimento}` : ""}</small></div>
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
        </div>
        <div className="clp-ox-acc">{emitida && op.cerradaEn ? <span className="clp-ox-cerrada-mini"><Check aria-hidden />Cerrada el {formatoFechaHora(op.cerradaEn)}</span> : null}</div>
      </section>
    </div>
  );
}
