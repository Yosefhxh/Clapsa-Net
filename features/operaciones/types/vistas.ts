import type { EstadoEtapa, ProcesoOp } from '../domain/etapas';
import type {
  MedioTransporte,
  Semaforo,
  TipoCargo,
  TipoCliente,
  TipoEvento,
  TipoOperacion,
  TipoProveedor,
} from '@prisma/client';
import type { EstadoOperacion } from '../domain/proceso';

/** Datos serializables que viajan del servidor a las pantallas. */

export interface Avance {
  completados: number;
  total: number;
  porcentaje: number;
}

export interface OperacionResumen {
  id: string;
  folio: string;
  folioManual: string | null;
  tipo: TipoOperacion;
  medio: MedioTransporte;
  aduana: string;
  eta: string | null;
  clienteNombre: string | null;
  clienteFolio: string | null;
  clienteRfc: string | null;
  clienteTipo: TipoCliente | null;
  importadorNombre: string | null;
  numeroPedimento: string | null;
  semaforo: Semaforo | null;
  estado: EstadoOperacion;
  situacion: string;
  fase: number;
  faseNombre: string;
  /** Cuántas etapas tiene la operación: 8 en importación, 6 en exportación. */
  totalEtapas: number;
  avance: Avance;
  /** Estado de la etapa del semáforo (reconocimiento o completada), para el tablero. */
  modulacion: EstadoEtapa | null;
  /** El pago de contribuciones (proforma o captura) ya está completado. */
  pagado: boolean;
  /** Fecha en que terminó cada etapa (8 en importación, 6 en exportación; null si no ha terminado). */
  finFase: (string | null)[];
  /** Lo siguiente que hay que hacer, para el tablero y la fila desplegable. */
  proximoPaso: string;
  contenedores: string[];
  creadaEn: string;
  cerradaEn: string | null;
  /** Marcada inactiva: oculta de la lista principal y sin poder trabajarse. */
  inactiva: boolean;
  /** Suma de los servicios de proveedores asignados (pagos a terceros) y cuántos son. */
  pagosTerceros: { total: number; cuantos: number; porServicio: { nombre: string; monto: number }[] };
  /** Total de la cuenta de gastos: servicios, contribuciones, otros, honorarios e IVA de honorarios. */
  cuentaTotal: number;
  /** Impuestos (contribuciones) capturados en la cuenta de gastos. */
  impuestos: number;
  /** Documentos obligatorios aprobados de los requeridos, y cuáles faltan. */
  documentos: { aprobados: number; requeridos: number; faltantes: string[]; porRevisar: string[] };
  /** Encargo conferido del importador (o del cliente directo); null sin cliente. */
  encargo: { conferido: boolean; vence: string | null } | null;
  /** Último movimiento registrado en la bitácora. */
  ultimoMovimiento: { descripcion: string; fecha: string } | null;
}

export interface ClienteOperacion {
  id: number;
  folio: string;
  razonSocial: string;
  rfc: string;
  tipo: TipoCliente;
  encargoConferido: boolean;
  fechaVigenciaEncargo: string | null;
  padronImportadores: boolean | null;
  domicilio?: string;
}

export interface EventoBitacora {
  id: string;
  fecha: string;
  usuario: string;
  tipo: TipoEvento;
  descripcion: string;
  /** Campo modificado, cuando el evento cambia un valor. */
  campo: string | null;
  antes: string | null;
  despues: string | null;
}

export interface CargoCuenta {
  id: string;
  tipo: TipoCargo;
  concepto: string;
  monto: number;
  moneda: string;
}

/** Documento subido en una etapa del proceso. */
export interface ArchivoEtapaVista {
  id: string;
  etapa: string;
  categoria: string;
  nombre: string;
  url: string;
  tamano: number;
  mime: string;
  subidoPor: string | null;
  subidoPorId: number | null;
  fecha: string;
  /** Revisión de Cumplimiento: quién, cuándo y, si se rechazó, por qué. */
  revision: "PENDIENTE" | "APROBADO" | "RECHAZADO";
  revisadoPor: string | null;
  revisadoEn: string | null;
  motivo: string | null;
}

export interface OperacionDetalle {
  id: string;
  folio: string;
  folioManual: string | null;
  /** Instrucciones del cliente o datos del embarque capturados al abrirla. */
  observaciones: string | null;
  tipo: TipoOperacion;
  medio: MedioTransporte;
  aduana: string;
  eta: string | null;
  etd: string | null;
  clavePedimento: string | null;
  numeroPedimento: string | null;
  /** Inicio del pedimento que ya se conoce: año + aduana (4 dígitos) y, si está en Configuración, la patente (8). Null sin aduana. */
  inicioPedimento: string | null;
  blGuia: string | null;
  naviera: string | null;
  puertoOrigen: string | null;
  incoterm: string | null;
  valorFactura: number | null;
  monedaFactura: string;
  vendedorExtranjero: string | null;
  fracciones: string | null;
  semaforo: Semaforo | null;
  ejecutivo: string | null;
  cerradaEn: string | null;
  /** Marcada inactiva: no se puede trabajar hasta reactivarla. */
  inactiva: boolean;
  creadaEn: string;
  cliente: ClienteOperacion | null;
  importador: ClienteOperacion | null;
  /** Cuántas operaciones tiene el cliente y la fecha de la más reciente. */
  clienteResumen: { operaciones: number; ultima: string | null } | null;
  estado: EstadoOperacion;
  situacion: string;
  fase: number;
  fases: string[];
  avance: Avance;
  /** Proceso por etapas (como la maqueta): estado, datos capturados y archivos de cada etapa. */
  proceso: ProcesoOp;
  etapasInicio: Record<string, string>;
  etapasFin: Record<string, string>;
  archivos: ArchivoEtapaVista[];
  /** Lo siguiente que hay que hacer (misma regla que el tablero). */
  proximoPaso: string;
  contenedores: { id: string; numero: string; tipo: string | null; precinto: string | null }[];
  eventos: EventoBitacora[];
  cargos: CargoCuenta[];
  /** Pagos a proveedores (pestaña «Pagos a terceros»). */
  gastos: GastoVista[];
  agencia: { honorariosBase: number; ivaHonorarios: number };
}

export interface GastoVista {
  id: string;
  proveedor: { id: number; razonSocial: string; rfc: string; tipo: TipoProveedor };
  /** Nombre del servicio (Flete Marítimo, UVA…). */
  servicio: string;
  /** Clave del servicio en la lista fija (para ubicarlo en su etapa del proceso). */
  servicioClave: string;
  monto: number;
  /** AAAA-MM-DD */
  fecha: string;
  nota: string | null;
  factura: { url: string; nombre: string; tamano: number } | null;
}

export interface OpcionCliente {
  id: number;
  folio: string;
  razonSocial: string;
  rfc: string;
  tipo: TipoCliente;
  clientePadreId: number | null;
  encargoConferido: boolean;
  fechaVigenciaEncargo: string | null;
  padronImportadores: boolean | null;
  /** false = dado de baja: no se ofrece para nuevas asignaciones. */
  activo: boolean;
}

export const ETIQUETA_MEDIO: Record<MedioTransporte, string> = {
  MARITIMO: 'Marítimo',
  AEREO: 'Aéreo',
  TERRESTRE: 'Terrestre',
  FERROVIARIO: 'Ferroviario',
};

