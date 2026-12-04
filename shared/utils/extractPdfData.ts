import { obtenerEstadoDesdeDireccion } from './estadosMexico'

export interface ExtractedPdfData {
  razonSocial: string
  rfc: string
  domicilio?: string
  /** Régimen(es) fiscal(es) de la sección «Regímenes» de la constancia. */
  regimenFiscal?: string
}

/** Regímenes de la constancia: los nombres entre «Regímenes» y «Obligaciones», sin sus fechas. */
export function extraerRegimen(texto: string): string {
  const plano = texto.replace(/\s+/g, ' ')
  const m = plano.match(/Reg[íi]menes:?\s*(.*?)\s*(?:Obligaciones:|$)/i)
  if (!m) return ''
  const cuerpo = m[1].replace(/R[ée]gimen\s+Fecha\s+Inicio\s+Fecha\s+Fin/i, ' ')
  return cuerpo
    .split(/\s*\d{2}\/\d{2}\/\d{4}\s*/)
    .map((x) => x.trim())
    .filter((x) => /^R[ée]gimen\b/i.test(x) && x.length <= 140)
    .join(' · ')
}

/* ---------- Domicilio de la constancia ---------- */

/*
 * La sección «Datos del domicilio registrado» es una tabla de dos columnas. Según el PDF, el texto llega con
 * dos etiquetas en el mismo renglón («Nombre de Vialidad: X Número Exterior: 12») o con un valor largo
 * partido en el renglón siguiente. Por eso se une toda la sección en un solo texto y se corta por etiquetas.
 */
const ETIQUETAS_DOMICILIO: [clave: string, etiqueta: RegExp][] = [
  ['cp', /C[óo]digo\s+Postal/],
  ['tipoVialidad', /Tipo\s+de\s+Vialidad/],
  ['vialidad', /Nombre\s+de\s+(?:la\s+)?Vialidad/],
  ['numExt', /N[úu]mero\s+Exterior/],
  ['numInt', /N[úu]mero\s+Interior/],
  ['colonia', /Nombre\s+de\s+la\s+Colonia/],
  ['localidad', /Nombre\s+de\s+la\s+Localidad/],
  ['municipio', /Nombre\s+del\s+Municipio\s+o\s+Demarcaci[óo]n\s+Territorial/],
  ['entidad', /Nombre\s+de\s+la\s+Entidad\s+Federativa/],
  ['entreCalle', /\bEntre\s+Calle/],
  ['yCalle', /\bY\s+Calle/],
]
/** Lo que sigue al domicilio en la constancia (ahí termina la sección). */
const FIN_DOMICILIO = /Correo\s+Electr[óo]nico|Tel\.?\s+Fijo|Tel\.?\s+M[óo]vil|Estado\s+del\s+domicilio|Estado\s+del\s+contribuyente|Actividades\s+Econ[óo]micas|Caracter[íi]sticas\s+fiscales|Reg[íi]menes|Obligaciones/i

const SIN_NUMERO = /^(?:S\/?N|SN|SIN\s+N[ÚU]MERO|NA|N\/A|NO\s+APLICA|0)$/i
/** Lo que cabe en un número exterior o interior: «123», «12-B», «KM 4.5», «LOTE 3», «S/N». */
const NUMERO = /^(?:KM\.?\s*[\d.]+|(?:LOTE|MZ|MANZANA|LT|EDIF|PISO|DEPTO|LOCAL|INT)\.?\s*\S+|S\/N|SIN\s+N[ÚU]MERO|[\dA-Z]*\d[\dA-Z]*(?:\s*[-/]\s*[\dA-Z]+)?)/i

/** Separa un número de lo que se coló detrás (la continuación de la calle, partida en otro renglón). */
function separarNumero(valor: string): [numero: string, resto: string] {
  const m = NUMERO.exec(valor)
  return m ? [m[0].trim(), valor.slice(m[0].length).trim()] : ['', valor]
}

/**
 * Arma «Calle #Ext Int X, Colonia, Municipio, ESTADO, CP» con los datos del domicilio de la constancia.
 * El estado sale de la lista de estados (para el selector); el CP, de los 5 dígitos de su etiqueta.
 */
export function extraerDomicilio(texto: string): string {
  const plano = texto.replace(/\s+/g, ' ')
  const inicio = plano.search(/Datos\s+del\s+domicilio\s+registrado/i)
  const desde = inicio >= 0 ? inicio : plano.search(/C[óo]digo\s+Postal\s*:/i)
  if (desde < 0) return ''
  let seccion = plano.slice(desde).replace(/^Datos\s+del\s+domicilio\s+registrado\s*/i, '')
  const fin = seccion.search(FIN_DOMICILIO)
  if (fin >= 0) seccion = seccion.slice(0, fin)

  // Dónde empieza cada etiqueta; el valor es lo que hay hasta la siguiente.
  const marcas = ETIQUETAS_DOMICILIO.flatMap(([clave, etq]) => {
    const m = new RegExp(`${etq.source}\\s*:?`, 'i').exec(seccion)
    return m ? [{ clave, ini: m.index, fin: m.index + m[0].length }] : []
  }).sort((x, y) => x.ini - y.ini)
  const v: Record<string, string> = {}
  marcas.forEach((m, i) => {
    v[m.clave] = seccion.slice(m.fin, marcas[i + 1]?.ini ?? seccion.length).replace(/^[\s:|]+|[\s|]+$/g, '').replace(/\s{2,}/g, ' ')
  })

  const cp = /\b\d{5}\b/.exec(v.cp ?? '')?.[0] ?? ''
  let calle = v.vialidad ?? ''
  // Lo que llega detrás del número exterior es la continuación de la calle (la celda de la izquierda).
  const [ext, sobra] = separarNumero(v.numExt ?? '')
  if (sobra) calle = `${calle} ${sobra}`.trim()
  // El interior puede ser solo texto («BODEGA B»): si no empieza con un número, se conserva completo.
  const int = separarNumero(v.numInt ?? '')[0] || (v.numInt ?? '').trim()
  const conNumero = [
    calle,
    ext && !SIN_NUMERO.test(ext) ? `#${ext}` : '',
    int && !SIN_NUMERO.test(int) ? `Int ${int}` : '',
  ].filter(Boolean).join(' ')

  const estado = obtenerEstadoDesdeDireccion(v.entidad ?? '')
  const municipio = (v.municipio || v.localidad || '').trim()
  return [conNumero, v.colonia ?? '', municipio, estado, cp]
    .map((x) => x.replace(/,/g, ' ').replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .join(', ')
}

type PdfTextItem = {
  str?: string
  hasEOL?: boolean
}

/** Lee el texto de todas las páginas del PDF. */
async function abrirPdf(file: File) {
  if (typeof window === 'undefined') {
    throw new Error('PDF extraction only available in browser')
  }
  const pdfjsLib = await import('pdfjs-dist')
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.js'
  return pdfjsLib.getDocument(await file.arrayBuffer()).promise
}

async function textoDe(pdf: Awaited<ReturnType<typeof abrirPdf>>) {
  let fullText = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const textContent = await page.getTextContent()
    const textItems = textContent.items as PdfTextItem[]
    const text = textItems
      .filter((item) => typeof item.str === 'string')
      .map((item) => `${item.str ?? ''}${item.hasEOL ? '\n' : ' '}`)
      .join('')
    fullText += text + '\n'
  }
  return fullText
}

export async function extractPdfData(file: File): Promise<ExtractedPdfData> {
  return parseConstanciaFiscal(await textoDe(await abrirPdf(file)))
}

/**
 * Lee la constancia y genera una miniatura nítida de la primera página
 * (ancho real según la densidad de la pantalla, para la vista ampliada).
 */
export async function leerConstancia(file: File): Promise<{ datos: ExtractedPdfData; miniatura: string | null }> {
  const pdf = await abrirPdf(file)
  const datos = parseConstanciaFiscal(await textoDe(pdf))
  let miniatura: string | null = null
  try {
    const pagina = await pdf.getPage(1)
    const base = pagina.getViewport({ scale: 1 })
    const ancho = Math.min(1600, Math.max(1100, Math.round(640 * (window.devicePixelRatio || 1))))
    const vista = pagina.getViewport({ scale: ancho / base.width })
    const lienzo = document.createElement('canvas')
    lienzo.width = vista.width
    lienzo.height = vista.height
    const ctx = lienzo.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, lienzo.width, lienzo.height)
    await pagina.render({ canvasContext: ctx, viewport: vista, canvas: lienzo }).promise
    miniatura = lienzo.toDataURL('image/png')
  } catch {
    // Sin miniatura: se muestra el documento genérico.
  }
  return { datos, miniatura }
}

export function parseConstanciaFiscal(text: string): ExtractedPdfData {
  const data: ExtractedPdfData = {
    razonSocial: '',
    rfc: '',
    domicilio: '',
    regimenFiscal: extraerRegimen(text),
  }

  const cleanText = text.replace(/\s+/g, ' ').trim()
  const lineas = text
    .split(/\n+/)
    .map((linea) => linea.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

  const normalizeName = (value: string) =>
    value
      .replace(/\s+/g, ' ')
      .replace(/^[:\-–\s|]+|[:\-–\s|]+$/g, '')
      .trim()

  const cleanupValue = (value: string) =>
    normalizeName(
      value.replace(/\b(RFC|CURP|DOMICILIO|ESTATUS|FECHA|FOLIO|C[ÓO]DIGO|DATOS|IDENTIFICACI[ÓO]N|SITUACI[ÓO]N|OBLIGACIONES|NOMBRE COMERCIAL)\b.*$/i, '')
    )

  // --- LÓGICA DE RFC Y NOMBRE (SIN CAMBIOS) ---
  const getFieldValue = (scopeLines: string[], labelPatterns: RegExp[]) => {
    for (let index = 0; index < scopeLines.length; index++) {
      const line = scopeLines[index]
      for (const labelPattern of labelPatterns) {
        const match = line.match(labelPattern)
        if (!match) continue
        const inlineValue = cleanupValue(match[1] ?? '')
        if (inlineValue && inlineValue !== '|') return inlineValue
        const nextLine = scopeLines[index + 1]
        if (nextLine && !/^(RFC|CURP|DOMICILIO|ESTATUS|FECHA|FOLIO|PRIMER APELLIDO|SEGUNDO APELLIDO|APELLIDO PATERNO|APELLIDO MATERNO|NOMBRE COMERCIAL|REGISTRO FEDERAL)/i.test(nextLine)) {
          return cleanupValue(nextLine)
        }
      }
    }
    return ''
  }

  const getPersonaFisicaName = (scopeLines: string[]) => {
    const nombre = getFieldValue(scopeLines, [/Nombre\s*\(s\)\s*[:|]\s*(.*)/i, /Nombres?\s*[:|]\s*(.*)/i])
    const apellidoPaterno = getFieldValue(scopeLines, [/Primer\s+Apellido\s*[:|]\s*(.*)/i, /Apellido\s+Paterno\s*[:|]\s*(.*)/i])
    const apellidoMaterno = getFieldValue(scopeLines, [/Segundo\s+Apellido\s*[:|]\s*(.*)/i, /Apellido\s+Materno\s*[:|]\s*(.*)/i])
    return [nombre, apellidoPaterno, apellidoMaterno].map(v => v.replace(/^\|/, '').trim()).filter(v => v.length > 1).join(' ')
  }

  const getTopNameCandidate = (scopeLines: string[]) => {
    for (let index = 0; index < scopeLines.length; index++) {
      if (/NOMBRE,?\s+DENOMINACI[ÓO]N\s+O\s+RAZ[ÓO]N SOCIAL/i.test(scopeLines[index])) {
        const candidateLines: string[] = []
        for (let previous = index - 1; previous >= 0 && candidateLines.length < 3; previous--) {
          const previousLine = scopeLines[previous]
          if (/^[A-ZÁÉÍÓÚÑ0-9'\s.]+$/.test(previousLine) && !/^(RFC|CURP|DATOS|VALIDA|NOMBRE|REGISTRO)/i.test(previousLine) && previousLine.length >= 4) {
            candidateLines.unshift(cleanupValue(previousLine))
            continue
          }
          if (candidateLines.length > 0) break
        }
        return candidateLines.join(' ').trim()
      }
    }
    return ''
  }

  const rfcRegex = /\b([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{0,3})\b/g
  const rfcMatches = cleanText.match(rfcRegex)
  if (rfcMatches) {
    for (const rfc of rfcMatches) {
      if (rfc.length >= 12 && rfc.length <= 13) {
        data.rfc = rfc
        break
      }
    }
  }

  const isFisica = data.rfc.length === 13
  const personaFisicaName = getPersonaFisicaName(lineas)

  if (isFisica && personaFisicaName) {
    data.razonSocial = personaFisicaName
  } else {
    const denominationMatch = cleanText.match(/Denominaci[óo]n\s*\/?\s*Raz[óo]n\s+Social\s*[:|]\s*(.*?)(?=R[ée]gimen Capital|RFC|CURP|$)/i)
    data.razonSocial = denominationMatch?.[1] ? cleanupValue(denominationMatch[1]) : (personaFisicaName || getTopNameCandidate(lineas) || 'No especificada')
  }

  data.domicilio = extraerDomicilio(text) || 'No especificado'

  return data
}