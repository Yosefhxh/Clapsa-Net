import type { MedioTransporte, TipoOperacion } from '@prisma/client'
import type { Permiso } from '@/shared/auth/permisos'

/*
 * Proceso por etapas, igual que la maqueta: cada etapa pide sus campos, sus documentos y sus requisitos.
 * Importación tiene 8 etapas y exportación 6. Este módulo no depende del servidor: lo usan la pantalla
 * (para el anillo de requisitos en vivo) y el servidor (para validar al completar).
 */

export type EstadoEtapa = 'pen' | 'prc' | 'rec' | 'ok'
export type EstadoRevisionDoc = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO'

export type CategoriaDoc =
  | 'factura' | 'pl' | 'bl' | 'transporte' | 'fotos' | 'inspeccion' | 'pedimento'
  | 'pago' | 'pedmod' | 'acta' | 'entrega' | 'cierre' | 'otros'

export const NOMBRE_CATEGORIA: Record<CategoriaDoc, string> = {
  factura: 'Factura Comercial', pl: 'Lista de Empaque', bl: 'Conocimiento de Embarque (BL)', transporte: 'Documentos de Transporte',
  fotos: 'Fotografías del Previo', inspeccion: 'Reporte de Inspección', pedimento: 'Pedimento', pago: 'Comprobante de Pago',
  pedmod: 'Pedimento Modulado', acta: 'Acta de Reconocimiento', entrega: 'Comprobante de Entrega',
  cierre: 'Factura y Cuenta de Gastos al Cliente', otros: 'Otros Documentos',
}

export interface CampoEtapa {
  k: string
  l: string
  t: 'date' | 'check' | 'select' | 'seg' | 'area' | 'text' | 'ped' | 'monto'
  req?: boolean
  ph?: string
  /** Opciones de un select: [valor, texto]. */
  op?: [string, string][]
  /** Texto y valor de un check. */
  txt?: string
  valor?: string
  /** Ocupa todo el ancho (debajo de la zona de campos y requisitos). */
  ancho?: boolean
  /** Va debajo de la zona de campos y requisitos, en dos columnas. */
  abajo?: boolean
  /** Color del punto de cada opción de un «seg» (semáforo). */
  puntos?: Record<string, string>
  /** El asterisco solo aparece cuando otro campo tiene ese valor (la fecha de pago, con el pago realizado). */
  reqSi?: [string, string]
}

export interface Etapa {
  k: string
  n: string
  /** Qué ocurre en la etapa (aparece al pasar el cursor por el título). */
  c: string
  campos: CampoEtapa[]
  docs: CategoriaDoc[]
  reqDocs?: CategoriaDoc[]
  especial?: 'proforma' | 'modulacion' | 'cierre'
}

const fechaPago: CampoEtapa[] = [
  { k: 'pagoRealizado', l: 'Estado del Pago', t: 'seg', op: [['Pendiente', 'Pendiente'], ['Realizado', 'Realizado']], req: true },
  { k: 'fechaPago', l: 'Fecha de Pago', t: 'date', reqSi: ['pagoRealizado', 'Realizado'] },
  { k: 'formaPago', l: 'Forma de Pago', t: 'select', op: [['PECA', 'PECA · Electrónico'], ['Ventanilla', 'Ventanilla bancaria']], ph: 'Elegir' },
  { k: 'banco', l: 'Banco', t: 'select', op: ['BBVA', 'Banamex', 'Banorte', 'Santander', 'HSBC', 'Scotiabank', 'Inbursa', 'Banregio', 'Banjército', 'Otro'].map((b) => [b, b] as [string, string]), ph: 'Elegir' },
  { k: 'operacion', l: 'No. Operación', t: 'text', ph: 'Número' },
  /** Se compara con los impuestos de la proforma (solo avisa si no coincide). */
  { k: 'importePagado', l: 'Importe Pagado', t: 'monto' },
]
const modulacion: CampoEtapa[] = [
  { k: 'fechaMod', l: 'Fecha de Modulación', t: 'date', req: true },
  { k: 'resultado', l: 'Resultado del Semáforo', t: 'seg', op: [['verde', 'Verde · Libre'], ['rojo', 'Rojo · Reconocimiento']], puntos: { verde: '#2E9E7A', rojo: '#E0614F' }, req: true },
  { k: 'fechaLib', l: 'Fecha de Liberación', t: 'date', req: true, abajo: true },
  { k: 'obsRec', l: 'Resultado del Reconocimiento', t: 'text', req: true, abajo: true, ph: 'Sin discrepancias, mercancía liberada' },
]

export const ETAPAS: Record<TipoOperacion, Etapa[]> = {
  IMPO: [
    { k: 'apertura', n: 'Apertura de Referencia', c: 'Pre-alerta', campos: [{ k: 'eta', l: 'ETA (Arribo Estimado)', t: 'date' }], docs: ['factura', 'pl', 'bl', 'otros'], reqDocs: ['factura', 'pl', 'bl'] },
    { k: 'arribo', n: 'Arribo y Revalidación', c: 'Llegada a la aduana', campos: [{ k: 'fechaArribo', l: 'Fecha de Arribo', t: 'date', req: true }, { k: 'revalidacion', l: 'Revalidación del BL', t: 'check', txt: 'BL Revalidado', valor: 'Revalidado', req: true }], docs: ['transporte', 'bl', 'otros'] },
    { k: 'previo', n: 'Previo', c: 'Inspección física', campos: [{ k: 'fechaPrevio', l: 'Fecha del Previo', t: 'date', req: true }, { k: 'incidencias', l: '¿Hubo Diferencias o Incidencias?', t: 'select', op: [['No', 'No'], ['Sí', 'Sí']], req: true }, { k: 'detalleInc', l: 'Diferencias o Incidencias Encontradas', t: 'area', ancho: true, ph: 'Describe faltantes, sobrantes, daños o diferencias contra la factura' }], docs: ['fotos', 'inspeccion'] },
    { k: 'glosa', n: 'Glosa y Clasificación', c: 'Clasificación arancelaria', campos: [{ k: 'fraccion', l: 'Fracción Arancelaria', t: 'text', req: true, ph: '8471.30.01' }, { k: 'nico', l: 'NICO', t: 'text', req: true, ph: '00' }, { k: 'ped', l: 'Número de Pedimento', t: 'ped', req: true }], docs: ['pedimento', 'otros'] },
    { k: 'pago', n: 'Proforma y Pago', c: 'Impuestos y honorarios', especial: 'proforma', campos: fechaPago, docs: ['pago'], reqDocs: ['pago'] },
    { k: 'modulacion', n: 'Despacho y Semáforo', c: 'Modulación', especial: 'modulacion', campos: modulacion, docs: ['pedmod', 'acta', 'otros'], reqDocs: ['pedmod'] },
    { k: 'entrega', n: 'Entrega', c: 'Salida y entrega al cliente', campos: [{ k: 'fechaEntrega', l: 'Fecha de Entrega', t: 'date', req: true }, { k: 'lugar', l: 'Lugar de Entrega', t: 'text', req: true, ph: 'Bodega del cliente, dirección' }], docs: ['entrega'], reqDocs: ['entrega'] },
    { k: 'cierre', n: 'Facturación y Cierre', c: 'Cuenta de gastos', especial: 'cierre', campos: [], docs: ['cierre'], reqDocs: ['cierre'] },
  ],
  EXPO: [
    { k: 'apertura', n: 'Apertura de Referencia', c: 'Datos iniciales', campos: [{ k: 'eta', l: 'Fecha Estimada de Embarque', t: 'date' }], docs: ['factura', 'pl', 'otros'], reqDocs: ['factura'] },
    { k: 'captura', n: 'Captura y Pago', c: 'Pedimento de exportación', especial: 'proforma', campos: [{ k: 'ped', l: 'Número de Pedimento de Exportación', t: 'ped', req: true }, ...fechaPago], docs: ['pedimento', 'pago'], reqDocs: ['pago'] },
    { k: 'ingreso', n: 'Ingreso a Aduana', c: 'Recinto fiscalizado', campos: [{ k: 'fechaIngreso', l: 'Fecha de Ingreso', t: 'date', req: true }], docs: ['transporte', 'otros'] },
    { k: 'modulacion', n: 'Semáforo', c: 'Modulación', especial: 'modulacion', campos: modulacion, docs: ['pedmod', 'acta', 'otros'], reqDocs: ['pedmod'] },
    { k: 'salida', n: 'Carga y Salida del País', c: 'Embarque', campos: [{ k: 'fechaSalida', l: 'Fecha de Carga o Salida', t: 'date', req: true }, { k: 'embarque', l: 'Buque, Vuelo o Transportista', t: 'text', req: true, ph: 'Ej. MSC Aurora · viaje 245E' }], docs: ['transporte'], reqDocs: ['transporte'] },
    { k: 'cierre', n: 'Cierre y Facturación', c: 'Cuenta de gastos', especial: 'cierre', campos: [], docs: ['cierre'], reqDocs: ['cierre'] },
  ],
}

/**
 * Permiso que pide una etapa además de «operaciones.operar». Validar y pagar el pedimento y modular piden
 * «pedimento.gestionar» para capturar sus datos y completarlas; completar el cierre emite la cuenta de
 * gastos y pide «cuenta.emitir». Las observaciones y los documentos conservan sus propios permisos.
 */
const PERMISO_ETAPA: Record<TipoOperacion, Record<string, Permiso>> = {
  IMPO: { pago: 'pedimento.gestionar', modulacion: 'pedimento.gestionar', cierre: 'cuenta.emitir' },
  EXPO: { captura: 'pedimento.gestionar', modulacion: 'pedimento.gestionar', cierre: 'cuenta.emitir' },
}
export const permisoEtapa = (tipo: TipoOperacion, k: string): Permiso | null => PERMISO_ETAPA[tipo][k] ?? null

export const totalEtapas = (tipo: TipoOperacion) => ETAPAS[tipo].length
export const nombreEtapa = (tipo: TipoOperacion, i: number) => ETAPAS[tipo][Math.min(Math.max(i, 0), ETAPAS[tipo].length - 1)].n

const TRANSPORTE: Record<MedioTransporte, string> = {
  MARITIMO: 'Conocimiento de Embarque (BL)', AEREO: 'Guía Aérea (AWB)', TERRESTRE: 'Carta Porte', FERROVIARIO: 'Carta Porte Ferroviaria',
}

/** Nombre del documento según la etapa y el medio (BL, guía aérea, carta porte, BL revalidado…). */
export function nombreDocumento(cat: CategoriaDoc, etapa: string, tipo: TipoOperacion, medio: MedioTransporte): string {
  if (cat === 'bl' && etapa === 'apertura' && tipo === 'IMPO') return TRANSPORTE[medio]
  if (cat === 'bl' && etapa === 'arribo') return medio === 'MARITIMO' ? 'BL Revalidado' : 'Guía Revalidada'
  if (cat === 'transporte' && etapa === 'apertura' && tipo === 'EXPO') return TRANSPORTE[medio]
  return NOMBRE_CATEGORIA[cat]
}

/** Formatos que acepta cada categoría. */
export const formatoCategoria = (cat: CategoriaDoc) => (cat === 'fotos' ? 'JPG, PNG o WEBP' : 'PDF o Imagen')
export const aceptaCategoria = (cat: CategoriaDoc) => (cat === 'fotos' ? 'image/jpeg,image/png,image/webp' : 'application/pdf,image/jpeg,image/png,image/webp')

/** Estado de la operación que necesitan los requisitos (igual en la pantalla y en el servidor). */
export interface ProcesoOp {
  tipo: TipoOperacion
  medio: MedioTransporte
  /** Fecha (YYYY-MM-DD) de apertura de la operación. */
  creada: string
  cerrada: boolean
  tieneCliente: boolean
  clienteForwarder: boolean
  tieneImportador: boolean
  actual: number
  estado: Record<string, EstadoEtapa>
  datos: Record<string, Record<string, string>>
  /** Documentos subidos; `revision` es la de Cumplimiento (sin dato se toma como aprobado). */
  archivos: { etapa: string; categoria: string; revision?: EstadoRevisionDoc }[]
  /** Suma de los conceptos de la proforma (impuestos, honorarios y otros cargos). */
  proforma: number
}

export interface Requisito {
  t: string
  ok: boolean
  cat?: CategoriaDoc
}

/** Fecha de hoy (YYYY-MM-DD) en la zona del país, igual para la pantalla y el servidor. */
export function hoyIso(ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
}
export const fechaValida = (v: string | undefined) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(new Date(`${v}T12:00:00`).getTime())
export const fechaCorta = (iso: string | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—')

/** «en 3 días», «hoy», «hace 2 días» junto a la ETA. */
export function etaRelativa(v: string | undefined, hoy = hoyIso()): string {
  if (!fechaValida(v)) return ''
  const n = Math.round((new Date(`${v}T12:00`).getTime() - new Date(`${hoy}T12:00`).getTime()) / 864e5)
  return n === 0 ? 'Hoy' : n > 0 ? `En ${n} Día${n === 1 ? '' : 's'}` : `Hace ${-n} Día${n === -1 ? '' : 's'}`
}

const datosDe = (op: ProcesoOp, k: string) => op.datos[k] ?? {}
export const archivosDe = (op: ProcesoOp, cat: string, etapa?: string) => op.archivos.filter((a) => a.categoria === cat && (!etapa || a.etapa === etapa))
const aprobado = (a: { revision?: EstadoRevisionDoc }) => !a.revision || a.revision === 'APROBADO'

/**
 * Regla 1.4.14 (expediente completo): un documento obligatorio cuenta solo si Cumplimiento lo aprobó.
 * Devuelve el requisito con su texto: falta, pendiente de aprobación o rechazado.
 */
function requisitoDocumento(op: ProcesoOp, cat: CategoriaDoc, e: Etapa): Requisito {
  const n = nombreDocumento(cat, e.k, op.tipo, op.medio)
  const de = archivosDe(op, cat, e.k)
  if (!de.length) return { t: n, cat, ok: false }
  if (de.some(aprobado)) return { t: n, cat, ok: true }
  return de.some((a) => a.revision === 'PENDIENTE') ? { t: `${n} pendiente de aprobación`, cat, ok: false } : { t: `${n} rechazado: sube uno nuevo`, cat, ok: false }
}

/** Documentos subidos que esperan la revisión de Cumplimiento en etapas aún no completadas. */
export function documentosPorRevisar(op: ProcesoOp): string[] {
  if (op.cerrada) return []
  return ETAPAS[op.tipo].flatMap((e) => (op.estado[e.k] === 'ok' ? [] : [...new Set(op.archivos.filter((a) => a.etapa === e.k && a.revision === 'PENDIENTE').map((a) => a.categoria))].map((c) => nombreDocumento(c as CategoriaDoc, e.k, op.tipo, op.medio))))
}

/** Documentos obligatorios de una etapa (las fotos del previo si hubo incidencias; el acta si el semáforo fue rojo). */
export function docsObligatorios(op: ProcesoOp, e: Etapa): CategoriaDoc[] {
  const d = datosDe(op, e.k)
  return [...(e.reqDocs ?? []), ...(e.k === 'previo' && d.incidencias === 'Sí' ? ['fotos' as const] : []), ...(e.k === 'modulacion' && d.resultado === 'rojo' ? ['acta' as const] : [])]
}

/** Fecha en que se pagó (YYYY-MM-DD) o ''. */
export function fechaPagoDe(op: ProcesoOp): string {
  const d = datosDe(op, op.tipo === 'IMPO' ? 'pago' : 'captura')
  return d.pagoRealizado === 'Realizado' ? d.fechaPago || '' : ''
}
/** Fecha de despacho: la de modulación (o de liberación si fue rojo), solo con la etapa completada. */
export function fechaDespachoDe(op: ProcesoOp): string {
  if (op.estado.modulacion !== 'ok') return ''
  const m = datosDe(op, 'modulacion')
  return m.resultado === 'rojo' ? m.fechaLib || '' : m.fechaMod || ''
}

/** Campos que se ven en la etapa (el detalle de incidencias y la liberación solo cuando aplican). */
export function camposVisibles(op: ProcesoOp, e: Etapa): CampoEtapa[] {
  const d = datosDe(op, e.k)
  return e.campos.filter((f) => {
    if (f.k === 'detalleInc') return d.incidencias === 'Sí'
    if (f.k === 'fechaLib' || f.k === 'obsRec') return d.resultado === 'rojo'
    return true
  })
}

/** Orden en que se dibujan los requisitos en el anillo (igual que la maqueta). */
const ORDEN_REQ: Record<string, string[]> = {
  apertura: ['Cliente asignado', 'Importador del pedimento', 'cat:factura', 'cat:bl', 'cat:pl'],
  arribo: ['Revalidación', 'Fecha de arribo'],
  previo: ['Resultado de incidencias', 'Incidencias descritas', 'cat:fotos', 'Fecha del previo'],
  glosa: ['Número de pedimento', 'Fracción', 'NICO'],
  pago: ['Pago marcado', 'cat:pago', 'Al menos un concepto', 'Fecha de pago'],
  captura: ['Número de pedimento', 'Pago marcado', 'cat:pago', 'Al menos un concepto', 'Fecha de pago'],
  modulacion: ['Resultado del semáforo', 'cat:pedmod', 'cat:acta', 'Resultado del reconocimiento', 'Fecha de liberación', 'Fecha de modulación'],
  entrega: ['cat:entrega', 'Fecha de entrega', 'Lugar de entrega'],
  salida: ['cat:transporte', 'Buque', 'Fecha de salida'],
}
function ordenar(req: Requisito[], k: string): Requisito[] {
  const orden = ORDEN_REQ[k] ?? []
  const rango = (r: Requisito) => {
    const i = r.cat ? orden.indexOf(`cat:${r.cat}`) : orden.findIndex((o) => !o.startsWith('cat:') && r.t.startsWith(o))
    return i < 0 ? orden.length : i
  }
  return req.map((r, i) => ({ r, i, g: rango(r) })).sort((a, b) => a.g - b.g || a.i - b.i).map((x) => x.r)
}

/** Requisitos para completar la etapa i (iguales a la maqueta). */
export function requisitos(op: ProcesoOp, i: number, hoy = hoyIso()): Requisito[] {
  const e = ETAPAS[op.tipo][i]
  const d = datosDe(op, e.k)
  const r: Requisito[] = []
  const fecha = (v: string | undefined, l: string, min?: string, minL?: string) => {
    const ok = fechaValida(v)
    r.push({ t: `${l} capturada`, ok })
    if (ok && v! > hoy) r.push({ t: `${l} no puede ser posterior a hoy`, ok: false })
    if (ok && min && v! < min) r.push({ t: `${l} no puede ser anterior a ${minL} (${fechaCorta(min)})`, ok: false })
  }
  if (e.k === 'apertura') {
    r.push({ t: 'Cliente asignado', ok: op.tieneCliente })
    if (op.tieneCliente && op.clienteForwarder) r.push({ t: 'Importador del pedimento elegido', ok: op.tieneImportador })
  }
  if (e.k === 'arribo') {
    fecha(d.fechaArribo, 'Fecha de arribo', op.creada, 'la apertura')
    r.push({ t: 'Revalidación concluida', ok: d.revalidacion === 'Revalidado' })
  }
  if (e.k === 'previo') {
    fecha(d.fechaPrevio, 'Fecha del previo', datosDe(op, 'arribo').fechaArribo, 'el arribo')
    r.push({ t: 'Resultado de incidencias indicado', ok: !!d.incidencias })
    if (d.incidencias === 'Sí') r.push({ t: 'Incidencias descritas', ok: (d.detalleInc || '').trim().length >= 5 })
  }
  if (e.k === 'glosa') {
    r.push({ t: 'Fracción arancelaria válida (8 dígitos)', ok: /^\d{8}$/.test((d.fraccion || '').replace(/\D/g, '')) })
    r.push({ t: 'NICO válido (2 dígitos)', ok: /^\d{2}$/.test((d.nico || '').replace(/\D/g, '')) })
  }
  if (e.k === 'glosa' || e.k === 'captura') r.push({ t: 'Número de pedimento (15 dígitos)', ok: (d.ped || '').replace(/\D/g, '').length === 15 })
  if (e.especial === 'proforma') {
    r.push({ t: 'Al menos un concepto con importe', ok: op.proforma > 0 })
    r.push({ t: 'Pago marcado como realizado', ok: d.pagoRealizado === 'Realizado' })
    if (d.pagoRealizado === 'Realizado') {
      const prev = op.tipo === 'IMPO' ? datosDe(op, 'previo').fechaPrevio : op.creada
      fecha(d.fechaPago, 'Fecha de pago', prev, op.tipo === 'IMPO' ? 'el previo' : 'la apertura')
    }
  }
  if (e.k === 'ingreso') fecha(d.fechaIngreso, 'Fecha de ingreso', fechaPagoDe(op), 'el pago')
  if (e.k === 'modulacion') {
    fecha(d.fechaMod, 'Fecha de modulación', op.tipo === 'IMPO' ? fechaPagoDe(op) : datosDe(op, 'ingreso').fechaIngreso, op.tipo === 'IMPO' ? 'el pago' : 'el ingreso')
    r.push({ t: 'Resultado del semáforo registrado', ok: d.resultado === 'verde' || d.resultado === 'rojo' })
    if (d.resultado === 'rojo') {
      fecha(d.fechaLib, 'Fecha de liberación', d.fechaMod, 'la modulación')
      r.push({ t: 'Resultado del reconocimiento descrito', ok: (d.obsRec || '').trim().length >= 3 })
    }
  }
  if (e.k === 'entrega') {
    fecha(d.fechaEntrega, 'Fecha de entrega', fechaDespachoDe(op), 'el despacho')
    r.push({ t: 'Lugar de entrega', ok: (d.lugar || '').trim().length >= 3 })
  }
  if (e.k === 'salida') {
    fecha(d.fechaSalida, 'Fecha de salida', fechaDespachoDe(op), 'el despacho')
    r.push({ t: 'Buque, vuelo o transportista', ok: (d.embarque || '').trim().length >= 3 })
  }
  for (const cat of docsObligatorios(op, e)) r.push(requisitoDocumento(op, cat, e))
  return ordenar(r, e.k)
}

/** Documentos obligatorios que faltan en las etapas aún no completadas (los de la etapa actual o anteriores, urgentes). */
export function documentosPendientes(op: ProcesoOp): { cat: CategoriaDoc; n: string; etapa: number; urg: boolean }[] {
  if (op.cerrada) return []
  const et = ETAPAS[op.tipo]
  let maxOk = -1
  et.forEach((e, j) => { if (op.estado[e.k] === 'ok') maxOk = j })
  const out: { cat: CategoriaDoc; n: string; etapa: number; urg: boolean }[] = []
  et.forEach((e, j) => {
    if (op.estado[e.k] === 'ok') return
    const urg = j < maxOk || j === op.actual
    const orden = ORDEN_REQ[e.k] ?? []
    const pos = (c: string) => { const x = orden.indexOf(`cat:${c}`); return x < 0 ? orden.length : x }
    for (const cat of [...docsObligatorios(op, e)].sort((a, b) => pos(a) - pos(b))) if (!archivosDe(op, cat, e.k).length) out.push({ cat, n: nombreDocumento(cat, e.k, op.tipo, op.medio), etapa: j, urg })
  })
  return out.sort((a, b) => Number(b.urg) - Number(a.urg) || a.etapa - b.etapa)
}

/** Etapas que piden otra completada antes (igual que la maqueta); las demás se pueden completar en cualquier orden. */
const ORDEN_ETAPA: Record<TipoOperacion, Record<string, [string, string]>> = {
  IMPO: { pago: ['glosa', 'Primero completa la glosa y el pedimento'], modulacion: ['pago', 'Primero completa el pago'], cierre: ['modulacion', 'La mercancía aún no se despacha'] },
  EXPO: { modulacion: ['captura', 'Primero completa la captura y el pago'], cierre: ['modulacion', 'La mercancía aún no se despacha'] },
}
/** Por qué todavía no se puede completar la etapa por el orden del proceso, o null. */
export function bloqueoOrden(op: Pick<ProcesoOp, 'tipo' | 'estado'>, k: string): string | null {
  const o = ORDEN_ETAPA[op.tipo][k]
  return o && op.estado[o[0]] !== 'ok' ? `${o[1]}.` : null
}

/** La primera etapa sin completar (la que sigue). */
export function etapaQueSigue(op: Pick<ProcesoOp, 'tipo' | 'estado'>): Etapa | null {
  return ETAPAS[op.tipo].find((e) => op.estado[e.k] !== 'ok') ?? null
}

/** Lo siguiente que hay que hacer en la operación. */
export function siguientePaso(op: ProcesoOp): string {
  if (op.cerrada) return 'Operación cerrada'
  if (!op.tieneCliente) return 'Asignar cliente'
  const e = ETAPAS[op.tipo][Math.min(op.actual, ETAPAS[op.tipo].length - 1)]
  if (e.k === 'modulacion' && datosDe(op, 'modulacion').resultado === 'rojo') return 'Liberar tras reconocimiento'
  return e.k === 'cierre' ? 'Cerrar la operación' : `Completar ${e.n.toLowerCase()}`
}

/** Etapas completadas en orden desde la primera (lo que llena las barras de avance). */
export function etapasCompletadas(op: Pick<ProcesoOp, 'tipo' | 'estado' | 'cerrada'>): number {
  const et = ETAPAS[op.tipo]
  if (op.cerrada) return et.length
  let n = 0
  while (n < et.length && op.estado[et[n].k] === 'ok') n++
  return n
}

/** Etiqueta del estado de una etapa, como la pastilla de la maqueta. */
export const ETIQUETA_ESTADO_ETAPA: Record<EstadoEtapa, string> = { pen: 'Pendiente', prc: 'En Proceso', rec: 'En Reconocimiento', ok: 'Completada' }


/** Tipos de concepto de la proforma, como la maqueta. */
export const TIPO_CONCEPTO: Record<'CONTRIBUCION' | 'HONORARIO' | 'OTRO', string> = { CONTRIBUCION: 'Impuestos', HONORARIO: 'Honorarios del despacho', OTRO: 'Otro concepto' }

/* ---------- Catálogo de documentos por etapa (Configuración → Documentos, solo lectura) ---------- */

export interface DocumentoCatalogoEtapa {
  cat: CategoriaDoc
  nombre: string
  /** Obligatorio, Opcional o la condición que lo vuelve obligatorio. */
  requisito: string
  obligatorio: boolean
  formato: string
}

/** Nombre del documento sin depender del medio (en Configuración se listan todos los medios). */
function nombreParaCatalogo(cat: CategoriaDoc, etapa: string, tipo: TipoOperacion): string {
  if ((cat === 'bl' && etapa === 'apertura' && tipo === 'IMPO') || (cat === 'transporte' && etapa === 'apertura' && tipo === 'EXPO')) {
    return 'Conocimiento de Embarque (BL), Guía Aérea (AWB) o Carta Porte, según el medio'
  }
  if (cat === 'bl' && etapa === 'arribo') return 'BL Revalidado (o Guía Revalidada)'
  return NOMBRE_CATEGORIA[cat]
}

/** Lo que pide cada etapa, igual que en Proceso: documento, si es obligatorio y formatos. */
export function catalogoDocumentos(tipo: TipoOperacion): { etapa: Etapa; docs: DocumentoCatalogoEtapa[] }[] {
  return ETAPAS[tipo].map((e) => ({
    etapa: e,
    docs: e.docs.map((cat) => {
      const fijo = (e.reqDocs ?? []).includes(cat)
      const condicion = e.k === 'previo' && cat === 'fotos' ? 'Si hubo incidencias' : e.k === 'modulacion' && cat === 'acta' ? 'Si el semáforo es rojo' : null
      return {
        cat,
        nombre: nombreParaCatalogo(cat, e.k, tipo),
        requisito: fijo ? 'Obligatorio' : condicion ?? 'Opcional',
        obligatorio: fijo,
        formato: `${formatoCategoria(cat)} · 5 MB${cat === 'fotos' ? ' · varias' : ''}`,
      }
    }),
  }))
}
