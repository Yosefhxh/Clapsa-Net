import { describe, expect, it } from 'vitest'
import { extraerDomicilio, parseConstanciaFiscal } from './extractPdfData'
import { obtenerEstadoDesdeDireccion } from './estadosMexico'

/* Textos con el formato de la Constancia de Situación Fiscal del SAT, con datos ficticios. */

const encabezado = `CÉDULA DE IDENTIFICACIÓN FISCAL
TRANSPORTES DEL PACÍFICO SA DE CV
Nombre, denominación o razón social
idCIF: 00000000000
RFC: TDP150312AB4
Denominación/Razón Social: TRANSPORTES DEL PACÍFICO SA DE CV
Régimen Capital: SOCIEDAD ANONIMA DE CAPITAL VARIABLE
`
const despues = `Actividades Económicas:
Orden Actividad Porcentaje Fecha Inicio Fecha Fin
1 Autotransporte local de carga general 100 12/03/2015
Regímenes:
Régimen Fecha Inicio Fecha Fin
Régimen General de Ley Personas Morales 12/03/2015
Obligaciones:
`

describe('extraerDomicilio', () => {
  it('separa las etiquetas que comparten renglón (dos columnas de la tabla)', () => {
    const texto = `${encabezado}Datos del domicilio registrado
Código Postal:23000 Tipo de Vialidad: CALLE
Nombre de Vialidad: ÁLVARO OBREGÓN Número Exterior: 1450
Número Interior: LOCAL 3 Nombre de la Colonia: CENTRO
Nombre de la Localidad: LA PAZ Nombre del Municipio o Demarcación Territorial: LA PAZ
Nombre de la Entidad Federativa: BAJA CALIFORNIA SUR Entre Calle: 5 DE MAYO
Y Calle: INDEPENDENCIA
Correo Electrónico: contacto@ejemplo.test
${despues}`
    expect(extraerDomicilio(texto)).toBe('ÁLVARO OBREGÓN #1450 Int LOCAL 3, CENTRO, LA PAZ, BAJA CALIFORNIA SUR, 23000')
  })

  it('une la calle partida en el renglón siguiente', () => {
    const texto = `${encabezado}Datos del domicilio registrado
Código Postal:44100 Tipo de Vialidad: AVENIDA (AV.)
Nombre de Vialidad: PROLONGACIÓN DE LOS Número Exterior: 2200
INSURGENTES NORTE
Número Interior: Nombre de la Colonia: LADRÓN DE GUEVARA
Nombre de la Localidad: GUADALAJARA Nombre del Municipio o Demarcación Territorial: GUADALAJARA
Nombre de la Entidad Federativa: JALISCO Entre Calle: CALLE MÉXICO
${despues}`
    expect(extraerDomicilio(texto)).toBe('PROLONGACIÓN DE LOS INSURGENTES NORTE #2200, LADRÓN DE GUEVARA, GUADALAJARA, JALISCO, 44100')
  })

  it('lee el valor en el renglón siguiente a su etiqueta', () => {
    const texto = `${encabezado}Datos del domicilio registrado
Código Postal:
64000
Tipo de Vialidad:
CALLE
Nombre de Vialidad:
PADRE MIER
Número Exterior:
S/N
Número Interior:
Nombre de la Colonia:
MONTERREY CENTRO
Nombre de la Localidad:
Nombre del Municipio o Demarcación Territorial:
MONTERREY
Nombre de la Entidad Federativa:
NUEVO LEÓN
Entre Calle:
${despues}`
    expect(extraerDomicilio(texto)).toBe('PADRE MIER, MONTERREY CENTRO, MONTERREY, NUEVO LEON, 64000')
  })

  it('reconoce Ciudad de México y no confunde Baja California con Baja California Sur', () => {
    const texto = `Datos del domicilio registrado
Código Postal:06600 Tipo de Vialidad: CALLE
Nombre de Vialidad: HAMBURGO Número Exterior: 12-B
Número Interior: Nombre de la Colonia: JUAREZ
Nombre de la Localidad: Nombre del Municipio o Demarcación Territorial: CUAUHTÉMOC
Nombre de la Entidad Federativa: CIUDAD DE MÉXICO Entre Calle:
${despues}`
    expect(extraerDomicilio(texto)).toBe('HAMBURGO #12-B, JUAREZ, CUAUHTÉMOC, CIUDAD DE MEXICO, 06600')
  })

  it('conserva un número interior escrito solo con texto', () => {
    const texto = `Datos del domicilio registrado
Código Postal:28000 Tipo de Vialidad: AVENIDA (AV.)
Nombre de Vialidad: DE LOS EJEMPLOS Número Exterior: 82
Número Interior: BODEGA B Nombre de la Colonia: CENTRO
Nombre de la Localidad: COLIMA Nombre del Municipio o Demarcación Territorial: COLIMA
Nombre de la Entidad Federativa: COLIMA Entre Calle: PRIMERA
${despues}`
    expect(extraerDomicilio(texto)).toBe('DE LOS EJEMPLOS #82 Int BODEGA B, CENTRO, COLIMA, COLIMA, 28000')
  })

  it('sin sección de domicilio devuelve vacío', () => {
    expect(extraerDomicilio('RFC: TDP150312AB4')).toBe('')
  })
})

describe('parseConstanciaFiscal', () => {
  it('extrae RFC, razón social, régimen y domicilio', () => {
    const d = parseConstanciaFiscal(`${encabezado}Datos del domicilio registrado
Código Postal:22000 Tipo de Vialidad: CALLE
Nombre de Vialidad: REVOLUCIÓN Número Exterior: 801
Número Interior: Nombre de la Colonia: ZONA CENTRO
Nombre de la Localidad: TIJUANA Nombre del Municipio o Demarcación Territorial: TIJUANA
Nombre de la Entidad Federativa: BAJA CALIFORNIA Entre Calle: SEGUNDA
${despues}`)
    expect(d.rfc).toBe('TDP150312AB4')
    expect(d.razonSocial).toBe('TRANSPORTES DEL PACÍFICO SA DE CV')
    expect(d.regimenFiscal).toBe('Régimen General de Ley Personas Morales')
    expect(d.domicilio).toBe('REVOLUCIÓN #801, ZONA CENTRO, TIJUANA, BAJA CALIFORNIA, 22000')
  })
})

describe('obtenerEstadoDesdeDireccion', () => {
  it('distingue Baja California Sur de Baja California', () => {
    expect(obtenerEstadoDesdeDireccion('Calle 1, La Paz, Baja California Sur, 23000')).toBe('BAJA CALIFORNIA SUR')
    expect(obtenerEstadoDesdeDireccion('Calle 1, Tijuana, Baja California, 22000')).toBe('BAJA CALIFORNIA')
  })
  it('toma el estado del final aunque la calle se llame como otro', () => {
    expect(obtenerEstadoDesdeDireccion('Calle México 12, Guadalajara, Jalisco, 44100')).toBe('JALISCO')
    expect(obtenerEstadoDesdeDireccion('Calle Puebla 3, Cuauhtémoc, Ciudad de México, 06700')).toBe('CIUDAD DE MEXICO')
    expect(obtenerEstadoDesdeDireccion('Av. Juárez 5, Toluca, Estado de México, 50000')).toBe('MEXICO')
  })
})
