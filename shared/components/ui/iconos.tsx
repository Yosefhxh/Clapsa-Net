/**
 * Íconos propios del sistema (trazo 2, extremos redondeados, 24 × 24).
 * Tienen la misma API que los de lucide-react (size, strokeWidth, className, aria-*),
 * así que se usan igual: import { Pencil } from "@/shared/components/ui/iconos".
 * Los que no están aquí se siguen tomando de lucide-react.
 */
import { createLucideIcon, type IconNode } from "lucide-react";

const icono = (nombre: string, nodo: IconNode) => createLucideIcon(nombre, nodo);

export const Home = icono("home", [["path",{"d":"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8","key":"home-0"}],["path",{"d":"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z","key":"home-1"}]]);
export const Building2 = icono("clientes", [["path",{"d":"M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z","key":"clientes-0"}],["path",{"d":"M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2","key":"clientes-1"}],["path",{"d":"M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2","key":"clientes-2"}],["path",{"d":"M10 6h4","key":"clientes-3"}],["path",{"d":"M10 10h4","key":"clientes-4"}],["path",{"d":"M10 14h4","key":"clientes-5"}],["path",{"d":"M10 18h4","key":"clientes-6"}]]);
export const Settings = icono("config", [["path",{"d":"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z","key":"config-0"}],["circle",{"cx":"12","cy":"12","r":"3","key":"config-1"}]]);
export const Search = icono("buscar", [["circle",{"cx":"11","cy":"11","r":"7","key":"buscar-0"}],["path",{"d":"m21 21-4.3-4.3","key":"buscar-1"}]]);
export const Pencil = icono("editar", [["path",{"d":"M12 20h9","key":"editar-0"}],["path",{"d":"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z","key":"editar-1"}]]);
export const Trash2 = icono("borrar", [["path",{"d":"M3 6h18","key":"borrar-0"}],["path",{"d":"M8 6V4h8v2","key":"borrar-1"}],["path",{"d":"M19 6l-1 14H6L5 6","key":"borrar-2"}]]);
export const Download = icono("descarga", [["path",{"d":"M12 15V3","key":"descarga-0"}],["path",{"d":"m7 10 5 5 5-5","key":"descarga-1"}],["path",{"d":"M5 21h14","key":"descarga-2"}]]);
export const Upload = icono("subir", [["path",{"d":"M12 15V4","key":"subir-0"}],["path",{"d":"m7 9 5-5 5 5","key":"subir-1"}],["path",{"d":"M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3","key":"subir-2"}]]);
export const Eye = icono("ver", [["path",{"d":"M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z","key":"ver-0"}],["circle",{"cx":"12","cy":"12","r":"3","key":"ver-1"}]]);
export const Clock = icono("reloj", [["circle",{"cx":"12","cy":"12","r":"9","key":"reloj-0"}],["path",{"d":"M12 7v5l3 2","key":"reloj-1"}]]);
export const TriangleAlert = icono("alerta", [["path",{"d":"M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z","key":"alerta-0"}],["path",{"d":"M12 9v4","key":"alerta-1"}],["path",{"d":"M12 17h.01","key":"alerta-2"}]]);
export const Lock = icono("candado", [["rect",{"x":"4","y":"11","width":"16","height":"10","rx":"2","key":"candado-0"}],["path",{"d":"M8 11V7a4 4 0 0 1 8 0v4","key":"candado-1"}]]);
export const Shield = icono("escudo", [["path",{"d":"M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z","key":"escudo-0"}]]);
export const FileText = icono("pdf", [["path",{"d":"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z","key":"pdf-0"}],["path",{"d":"M14 2v6h6","key":"pdf-1"}],["path",{"d":"M9 15h6","key":"pdf-2"}],["path",{"d":"M9 11h2","key":"pdf-3"}]]);
export const LayoutGrid = icono("tarjetas", [["rect",{"x":"3","y":"3","width":"7.5","height":"7.5","rx":"1.5","key":"tarjetas-0"}],["rect",{"x":"13.5","y":"3","width":"7.5","height":"7.5","rx":"1.5","key":"tarjetas-1"}],["rect",{"x":"3","y":"13.5","width":"7.5","height":"7.5","rx":"1.5","key":"tarjetas-2"}],["rect",{"x":"13.5","y":"13.5","width":"7.5","height":"7.5","rx":"1.5","key":"tarjetas-3"}]]);
export const List = icono("lista", [["path",{"d":"M8 6h13M8 12h13M8 18h13","key":"lista-0"}],["path",{"d":"M3.5 6h.01M3.5 12h.01M3.5 18h.01","key":"lista-1"}]]);
export const GripVertical = icono("grip", [["circle",{"cx":"9","cy":"6","r":"1.2","key":"grip-0"}],["circle",{"cx":"15","cy":"6","r":"1.2","key":"grip-1"}],["circle",{"cx":"9","cy":"12","r":"1.2","key":"grip-2"}],["circle",{"cx":"15","cy":"12","r":"1.2","key":"grip-3"}],["circle",{"cx":"9","cy":"18","r":"1.2","key":"grip-4"}],["circle",{"cx":"15","cy":"18","r":"1.2","key":"grip-5"}]]);
export const CalendarClock = icono("calreloj", [["path",{"d":"M21 10V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5","key":"calreloj-0"}],["path",{"d":"M16 2v4M8 2v4M3 10h7","key":"calreloj-1"}],["circle",{"cx":"17","cy":"17","r":"5","key":"calreloj-2"}],["path",{"d":"M17 15v2.2l1.5 1","key":"calreloj-3"}]]);
export const Ship = icono("barco", [["path",{"d":"M2 20c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0","key":"barco-0"}],["path",{"d":"M4 17 3 12h18l-2.5 5","key":"barco-1"}],["path",{"d":"M6 12V8h9l3 4","key":"barco-2"}],["path",{"d":"M10 8V5h3","key":"barco-3"}]]);
export const Package = icono("caja", [["path",{"d":"M21 8 12 3 3 8v8l9 5 9-5z","key":"caja-0"}],["path",{"d":"m3 8 9 5 9-5","key":"caja-1"}],["path",{"d":"M12 13v8","key":"caja-2"}]]);
export const IdCard = icono("ficha", [["rect",{"x":"3","y":"4","width":"18","height":"16","rx":"2.5","key":"ficha-0"}],["circle",{"cx":"9","cy":"10.5","r":"2.2","key":"ficha-1"}],["path",{"d":"M5.6 16.5c.5-1.8 1.9-2.8 3.4-2.8s2.9 1 3.4 2.8","key":"ficha-2"}],["path",{"d":"M15 9.5h3.5M15 13h3.5","key":"ficha-3"}]]);
export const Columns3 = icono("columnas", [["rect",{"x":"3","y":"4","width":"18","height":"16","rx":"2","key":"columnas-0"}],["path",{"d":"M9 4v16","key":"columnas-1"}],["path",{"d":"M15 4v16","key":"columnas-2"}]]);
export const Mail = icono("correo", [["rect",{"x":"3","y":"5","width":"18","height":"14","rx":"2","key":"correo-0"}],["path",{"d":"m3 7 9 6 9-6","key":"correo-1"}]]);
export const Phone = icono("telefono", [["path",{"d":"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2","key":"telefono-0"}]]);
export const ExternalLink = icono("abrir", [["path",{"d":"M14 4h6v6","key":"abrir-0"}],["path",{"d":"M20 4 10 14","key":"abrir-1"}],["path",{"d":"M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5","key":"abrir-2"}]]);
export const ChevronUp = icono("flecha", [["path",{"d":"m6 15 6-6 6 6","key":"flecha-0"}]]);
/** Mismo trazo que TriangleAlert (nombre anterior de Lucide). */
export const AlertTriangle = TriangleAlert;
/** Escudo con o sin palomita: el sistema usa un solo escudo. */
export const ShieldCheck = Shield;
