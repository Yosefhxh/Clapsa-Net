import type {
  EstadoDocumento,
  EstadoPaso,
  HitoOperativo,
  MedioTransporte,
  RequisitoDocumento,
  Semaforo,
  TipoCargo,
  TipoCliente,
  TipoDocumento,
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
  avance: Avance;
  estadosPasos: Partial<Record<HitoOperativo, EstadoPaso>>;
  /** Fecha en que terminó cada una de las 8 etapas (null si no ha terminado). */
  finFase: (string | null)[];
  /** Lo siguiente que hay que hacer, para el tablero y la fila desplegable. */
  proximoPaso: string;
  documentosRechazados: number;
  contenedores: string[];
  creadaEn: string;
  cerradaEn: string | null;
  /** Suma de los servicios de proveedores asignados (pagos a terceros) y cuántos son. */
  pagosTerceros: { total: number; cuantos: number; porServicio: { nombre: string; monto: number }[] };
  /** Total de la cuenta de gastos: servicios, contribuciones, otros, honorarios e IVA de honorarios. */
  cuentaTotal: number;
  /** Impuestos (contribuciones) capturados en la cuenta de gastos. */
  impuestos: number;
  /** Documentos obligatorios aprobados de los requeridos, y cuáles faltan. */
  documentos: { aprobados: number; requeridos: number; faltantes: string[] };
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

export interface PasoOperacion {
  id: string;
  clave: HitoOperativo;
  nombre: string;
  descripcion: string | null;
  fase: number;
  orden: number;
  estado: EstadoPaso;
  fechaInicio: string | null;
  fechaFin: string | null;
  tiempoInvertido: number | null;
  slaHoras: number | null;
  esServicio: boolean;
  proveedor: { id: number; razonSocial: string } | null;
  costo: number | null;
  responsable: string | null;
  bloqueo: string | null;
  observaciones: string | null;
}

export interface DocumentoExpediente {
  id: string;
  tipo: TipoDocumento;
  nombre: string;
  descripcion: string | null;
  requisito: RequisitoDocumento;
  estado: EstadoDocumento;
  url: string | null;
  nombreArchivo: string | null;
  motivoRechazo: string | null;
  subidoPor: string | null;
  subidoEn: string | null;
  revisadoPor: string | null;
  revisadoEn: string | null;
}

export interface EventoBitacora {
  id: string;
  fecha: string;
  usuario: string;
  tipo: TipoEvento;
  descripcion: string;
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

export interface OperacionDetalle {
  id: string;
  folio: string;
  folioManual: string | null;
  tipo: TipoOperacion;
  medio: MedioTransporte;
  aduana: string;
  eta: string | null;
  etd: string | null;
  clavePedimento: string | null;
  numeroPedimento: string | null;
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
  /** Lo siguiente que hay que hacer (misma regla que el tablero). */
  proximoPaso: string;
  documentosObligatoriosAprobados: boolean;
  contenedores: { id: string; numero: string; tipo: string | null }[];
  pasos: PasoOperacion[];
  documentos: DocumentoExpediente[];
  eventos: EventoBitacora[];
  cargos: CargoCuenta[];
  /** Pagos a proveedores (pestaña «Pagos a terceros»). */
  gastos: GastoVista[];
  agencia: { honorariosBase: number; ivaHonorarios: number };
}

export interface GastoVista {
  id: string;
  proveedor: { id: number; razonSocial: string; rfc: string; tipo: TipoProveedor };
  pasoId: string;
  servicio: string;
  monto: number;
  /** AAAA-MM-DD */
  fecha: string;
  nota: string | null;
  factura: { url: string; nombre: string; tamano: number } | null;
  /** Nació de asignar un proveedor a un paso en Proceso. */
  deProceso: boolean;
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

export const ETIQUETA_ESTADO_PASO: Record<EstadoPaso, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  RECONOCIMIENTO: 'En reconocimiento',
  COMPLETADO: 'Completado',
  NO_APLICA: 'No aplica',
};

export const ETIQUETA_ESTADO_DOCUMENTO: Record<EstadoDocumento, string> = {
  PENDIENTE: 'Pendiente',
  POR_REVISAR: 'Por revisar',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
};
