"use client";

import { formatoFecha, formatoFechaHora, formatoMoneda } from "@/shared/utils/formato";
import { ETIQUETA_MEDIO, type OperacionDetalle } from "../types/vistas";
import type { calcularCuenta } from "../components/detalle/TabCuentaGastos";

/** Logo del sistema como imagen embebible en el PDF (si no carga, el PDF sale sin logo). */
async function logoDataUrl(): Promise<string | null> {
  try {
    // Se reduce a 480 px de ancho: en el PDF mide 120 pt, así que no pierde nitidez y el archivo pesa poco.
    const img = new Image();
    img.src = "/clapsa-logo.png";
    await img.decode();
    const lienzo = document.createElement("canvas");
    lienzo.width = 480;
    lienzo.height = Math.round((480 * img.naturalHeight) / img.naturalWidth);
    lienzo.getContext("2d")?.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL("image/png");
  } catch {
    return null;
  }
}

/** PDF de la cuenta de gastos (tamaño carta), con los colores del sistema y marca de agua si es borrador. */
export async function descargarCuentaPdf(op: OperacionDetalle, t: ReturnType<typeof calcularCuenta>) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48, R = W - M;
  const AZ: [number, number, number] = [42, 72, 166], TX: [number, number, number] = [43, 52, 69], SU: [number, number, number] = [91, 100, 120], LI: [number, number, number] = [222, 227, 236];
  const color = (rgb: [number, number, number]) => doc.setTextColor(...rgb);
  const emitida = op.estado === "CERRADA";
  const imp = t.contribuciones.reduce((a, x) => a + x.monto, 0);
  const otros = t.otros.reduce((a, x) => a + x.monto, 0);
  const prov = t.servicios.reduce((a, x) => a + x.monto, 0);
  const hon = t.honorarios.reduce((a, x) => a + x.monto, 0);

  const logo = await logoDataUrl();
  if (logo) { try { doc.addImage(logo, "PNG", M, M - 6, 120, 31); } catch { /* sin logo */ } }
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); color(AZ); doc.text("CUENTA DE GASTOS", R, M + 8, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); color(TX); doc.text(op.folio, R, M + 24, { align: "right" });
  color(SU); doc.text(emitida && op.cerradaEn ? `Emitida ${formatoFecha(op.cerradaEn)}` : `Borrador · ${formatoFecha(new Date().toISOString())}`, R, M + 38, { align: "right" });
  doc.setFontSize(8.5); doc.text("Conexión Logística y Aduanera del Pacífico S.A.", M, M + 48);
  let y = M + 66; doc.setDrawColor(...LI); doc.setLineWidth(1); doc.line(M, y, R, y); y += 22;

  const bloque = (x: number, titulo: string, lineas: [string, boolean?][]) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); color(SU); doc.text(titulo, x, y);
    let yy = y + 15;
    lineas.filter(([txt]) => txt).forEach(([txt, fuerte]) => {
      doc.setFont("helvetica", fuerte ? "bold" : "normal"); doc.setFontSize(fuerte ? 10.5 : 9.5); color(fuerte ? TX : SU);
      (doc.splitTextToSize(txt, (R - M) / 2 - 16) as string[]).forEach((l) => { doc.text(l, x, yy); yy += 13; });
    });
    return yy;
  };
  const c = op.cliente, im = op.importador;
  const y1 = bloque(M, "CLIENTE", [[c ? c.razonSocial : "Sin cliente asignado", true], [c ? `RFC ${c.rfc}` : ""], [c?.domicilio ?? ""], ...(im && c && im.id !== c.id ? [[`Importador: ${im.razonSocial}`] as [string]] : [])]);
  // Fecha de despacho: cuando se completó la etapa del semáforo.
  const despacho = op.etapasFin.modulacion ?? null;
  const y2 = bloque(M + (R - M) / 2 + 8, "OPERACIÓN", [[`${op.tipo === "IMPO" ? "Importación" : "Exportación"} · ${op.aduana}`, true], [`Pedimento ${op.numeroPedimento ?? "por asignar"}`], [`Despacho ${despacho ? formatoFecha(despacho) : "—"}`], [`Medio: ${ETIQUETA_MEDIO[op.medio]}`]]);
  y = Math.max(y1, y2) + 8; doc.line(M, y, R, y); y += 26;

  const encabezado = (txt: string) => { doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); color(AZ); doc.text(txt, M, y); color(SU); doc.text("IMPORTE", R, y, { align: "right" }); y += 8; doc.line(M, y, R, y); y += 16; };
  const renglon = (txt: string, v: number, sangria = 0) => {
    if (y > H - 160) { doc.addPage(); y = M + 20; }
    doc.setFont("helvetica", "normal"); doc.setFontSize(sangria ? 9 : 10); color(sangria ? SU : TX);
    doc.text((doc.splitTextToSize(txt, R - M - 120 - sangria) as string[])[0], M + sangria, y); doc.text(formatoMoneda(v), R, y, { align: "right" }); y += sangria ? 14 : 18;
  };
  const subtotal = (v: number) => { y += 2; doc.line(R - 200, y - 10, R, y - 10); doc.setFont("helvetica", "bold"); doc.setFontSize(10); color(TX); doc.text("Subtotal", R - 120, y + 2, { align: "right" }); doc.text(formatoMoneda(v), R, y + 2, { align: "right" }); y += 28; };

  encabezado("GASTOS POR CUENTA DEL CLIENTE");
  renglon("Impuestos pagados", imp);
  t.contribuciones.forEach((x) => renglon(x.concepto, x.monto, 14));
  renglon(`Gastos de proveedores (${t.servicios.length})`, prov);
  t.servicios.forEach((s) => renglon(`${s.concepto} · ${s.origen}`, s.monto, 14));
  renglon("Otros gastos", otros);
  t.otros.forEach((x) => renglon(x.concepto, x.monto, 14));
  subtotal(imp + prov + otros);
  encabezado("SERVICIOS DE LA AGENCIA");
  renglon("Honorarios del despacho", hon);
  renglon(`IVA ${Math.round(op.agencia.ivaHonorarios * 100)} % de honorarios`, t.iva);
  subtotal(hon + t.iva);
  if (y > H - 120) { doc.addPage(); y = M + 20; }
  doc.setFillColor(...AZ); doc.roundedRect(M, y, R - M, 44, 6, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(255, 255, 255); doc.text("TOTAL A PAGAR", M + 16, y + 27); doc.setFontSize(15); doc.text(formatoMoneda(t.total), R - 16, y + 28, { align: "right" });

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    if (!emitida) {
      doc.saveGraphicsState();
      try { doc.setGState(doc.GState({ opacity: 0.07 })); } catch { /* sin transparencia */ }
      doc.setFont("helvetica", "bold"); doc.setFontSize(96); doc.setTextColor(42, 72, 166); doc.text("BORRADOR", W / 2, H / 2 + 40, { align: "center", angle: 35 });
      doc.restoreGraphicsState();
    }
    doc.setDrawColor(...LI); doc.line(M, H - 40, R, H - 40); doc.setFont("helvetica", "normal"); doc.setFontSize(8); color(SU);
    doc.text(`Generado en CLAPSA NET · ${formatoFechaHora(new Date().toISOString())}`, M, H - 26); doc.text(`Página ${i} de ${paginas}`, R, H - 26, { align: "right" });
  }
  doc.save(`cuenta-de-gastos-${op.folio}.pdf`);
}
