/** Panel de control: 5 lugares donde van los widgets; el tamaño de cada lugar depende de cuáles estén visibles. */

export const LUGARES = ['s1', 's2', 's3', 's4', 's5'] as const;
export const WIDGETS_PANEL = ['flujo', 'tareas', 'semana', 'dinero', 'act'] as const;

export type Lugar = (typeof LUGARES)[number];
export type WidgetPanel = (typeof WIDGETS_PANEL)[number];
export type Tamano = 'franja' | 'grande' | 'mediano';
/** Qué widget ocupa cada lugar (null = lugar vacío porque su widget se ocultó). */
export type Acomodo = Record<Lugar, WidgetPanel | null>;

/** Clave con la que el navegador recuerda el acomodo para el esqueleto del panel. */
export const PANEL_RECORDADO = 'panel-acomodo';

export const ACOMODO_INICIAL: Acomodo = { s1: 'flujo', s2: 'tareas', s3: 'semana', s4: 'dinero', s5: 'act' };

export const NOMBRE_WIDGET: Record<WidgetPanel, string> = {
  flujo: 'Flujo de operaciones',
  tareas: 'Qué hacer ahora',
  semana: 'Agenda de la semana',
  dinero: 'Dinero en curso',
  act: 'Actividad reciente',
};

export const TAMANO_TXT: Record<Tamano, string> = { franja: 'Franja', grande: 'Grande', mediano: 'Mediano' };

/** Clave de la preferencia del usuario que guarda su acomodo. */
export const PREFERENCIA_PANEL = 'home.panel';

/** Acomodo válido a partir de lo guardado: cada widget a lo más una vez; si no sirve, el inicial. */
export function normalizarAcomodo(guardado: unknown): Acomodo {
  if (!guardado || typeof guardado !== 'object') return { ...ACOMODO_INICIAL };
  const g = guardado as Record<string, unknown>;
  const vistos = new Set<string>();
  const res = {} as Acomodo;
  for (const s of LUGARES) {
    const w = g[s];
    if (typeof w === 'string' && (WIDGETS_PANEL as readonly string[]).includes(w) && !vistos.has(w)) {
      vistos.add(w);
      res[s] = w as WidgetPanel;
    } else res[s] = null;
  }
  return vistos.size ? res : { ...ACOMODO_INICIAL };
}

/**
 * Cuadrícula según los lugares ocupados: s1 y s5 son franjas a todo lo ancho; s2–s4 forman el cuerpo
 * (s2 grande a la izquierda y s3/s4 medianos a la derecha; si faltan, los que quedan crecen).
 */
export function geometria(a: Acomodo) {
  const filas: string[] = [], areas: string[] = [];
  const tam: Partial<Record<Lugar, Tamano>> = {};
  let cols = 'minmax(0, 1.55fr) minmax(0, 1fr)';
  if (a.s1) { areas.push('"s1 s1"'); filas.push('auto'); tam.s1 = 'franja'; }
  const m = (['s2', 's3', 's4'] as const).filter((s) => a[s]);
  if (m.length === 3) { areas.push('"s2 s3"', '"s2 s4"'); filas.push('minmax(0, 1fr)', 'minmax(0, 1fr)'); tam.s2 = 'grande'; tam.s3 = 'mediano'; tam.s4 = 'mediano'; }
  else if (m.length === 2 && a.s2) { areas.push(`"s2 ${m[1]}"`); filas.push('minmax(0, 1fr)'); tam.s2 = 'grande'; tam[m[1]] = 'grande'; }
  else if (m.length === 2) { areas.push('"s3 s4"'); filas.push('minmax(0, 1fr)'); cols = 'minmax(0, 1fr) minmax(0, 1fr)'; tam.s3 = 'grande'; tam.s4 = 'grande'; }
  else if (m.length === 1) { areas.push(`"${m[0]} ${m[0]}"`); filas.push('minmax(0, 1fr)'); tam[m[0]] = 'grande'; }
  if (a.s5) { areas.push('"s5 s5"'); filas.push('auto'); tam.s5 = 'franja'; }
  if (!m.length && filas.length) filas[0] = 'minmax(0, 1fr)';
  return { cols, filas: filas.join(' '), areas: areas.join(' '), tam };
}

/** Intercambia los widgets de dos lugares. */
export function intercambiar(a: Acomodo, s1: Lugar, s2: Lugar): Acomodo {
  if (s1 === s2) return a;
  return { ...a, [s1]: a[s2], [s2]: a[s1] };
}

/** Oculta un widget (deja su lugar vacío). */
export function ocultar(a: Acomodo, w: WidgetPanel): Acomodo {
  const s = LUGARES.find((x) => a[x] === w);
  return s ? { ...a, [s]: null } : a;
}

/** Muestra un widget oculto en el primer lugar vacío. */
export function mostrar(a: Acomodo, w: WidgetPanel): Acomodo {
  if (LUGARES.some((x) => a[x] === w)) return a;
  const s = LUGARES.find((x) => !a[x]);
  return s ? { ...a, [s]: w } : a;
}

export const ocultos = (a: Acomodo) => WIDGETS_PANEL.filter((w) => !LUGARES.some((s) => a[s] === w));
