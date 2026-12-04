export const ESTADOS_MEXICO = [
  "AGUASCALIENTES",
  "BAJA CALIFORNIA",
  "BAJA CALIFORNIA SUR",
  "CAMPECHE",
  "CHIAPAS",
  "CHIHUAHUA",
  "CIUDAD DE MEXICO",
  "COAHUILA",
  "COLIMA",
  "DURANGO",
  "GUANAJUATO",
  "GUERRERO",
  "HIDALGO",
  "JALISCO",
  "MEXICO",
  "MICHOACAN",
  "MORELOS",
  "NAYARIT",
  "NUEVO LEON",
  "OAXACA",
  "PUEBLA",
  "QUERETARO",
  "QUINTANA ROO",
  "SAN LUIS POTOSI",
  "SINALOA",
  "SONORA",
  "TABASCO",
  "TAMAULIPAS",
  "TLAXCALA",
  "VERACRUZ",
  "YUCATAN",
  "ZACATECAS",
] as const;

const ESTADO_ALIAS: Record<string, string[]> = {
  "CIUDAD DE MEXICO": ["CIUDAD DE MEXICO", "CDMX", "DISTRITO FEDERAL"],
  "MEXICO": ["MEXICO", "ESTADO DE MEXICO", "EDO MEX", "EDO. MEX", "EDO DE MEXICO"],
};

export function normalizarTexto(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();
}

const palabras = (v: string) => ` ${normalizarTexto(v).replace(/[^A-Z0-9]+/g, " ").trim()} `;

/** Nombres y alias de cada estado, del más largo al más corto: «Baja California Sur» antes que «Baja California». */
const BUSQUEDA_ESTADOS = ESTADOS_MEXICO
  .flatMap((estado) => (ESTADO_ALIAS[estado] ?? [estado]).map((alias) => ({ estado, alias: palabras(alias) })))
  .sort((a, b) => b.alias.length - a.alias.length);

/**
 * El estado mencionado en la dirección (palabra completa), o "".
 * Si aparecen varios (por ejemplo «CALLE MEXICO 12, GUADALAJARA, JALISCO»), gana el último: ahí va el estado.
 */
export function obtenerEstadoDesdeDireccion(direccion: string) {
  const texto = palabras(direccion);
  let mejor = { estado: "", fin: -1 };
  for (const { estado, alias } of BUSQUEDA_ESTADOS) {
    const fin = texto.lastIndexOf(alias) + alias.length;
    if (fin > alias.length - 1 && fin > mejor.fin) mejor = { estado, fin };
  }
  return mejor.estado;
}
