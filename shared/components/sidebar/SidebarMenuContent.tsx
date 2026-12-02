import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Truck, BriefcaseBusiness, UserRound, Ellipsis, type LucideIcon } from "lucide-react";
import { Home, Building2, Settings } from "@/shared/components/ui/iconos";
import { MenuItem } from "./MenuItem";

interface MenuLink {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Destino al picar el icono. */
  href: string;
  /** Prefijo de ruta que deja el icono activo (incluye sus sub opciones). */
  match: string;
}

/** Cápsula de arriba: módulos de trabajo diario. */
const MENU_PRINCIPAL: MenuLink[] = [
  { id: "home", label: "Home", icon: Home, href: "/", match: "/" },
  { id: "clientes", label: "Clientes", icon: Building2, href: "/clientes/directo", match: "/clientes" },
  { id: "proveedores", label: "Proveedores", icon: Truck, href: "/proveedores", match: "/proveedores" },
  { id: "operaciones", label: "Operaciones", icon: BriefcaseBusiness, href: "/operaciones", match: "/operaciones" },
];

/** Cápsula de abajo: administración de la cuenta. */
const MENU_CUENTA: MenuLink[] = [
  { id: "usuarios", label: "Usuarios", icon: UserRound, href: "/usuarios", match: "/usuarios" },
  { id: "configuracion", label: "Configuración", icon: Settings, href: "/configuracion", match: "/configuracion" },
];

const activo = (pathname: string, match: string) =>
  match === "/" ? pathname === "/" : pathname === match || pathname.startsWith(`${match}/`);

/**
 * Celular: barra fija abajo con 5 accesos (los 4 módulos y «Más», que abre Usuarios y Configuración).
 */
export function BarraInferior() {
  const pathname = usePathname();
  // «Más» recuerda en qué ruta se abrió: al navegar a otra, queda cerrado solo.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const mas = abiertoEn === pathname;
  const setMas = (v: boolean | ((x: boolean) => boolean)) => setAbiertoEn((typeof v === "function" ? v(mas) : v) ? pathname : null);
  const enCuenta = MENU_CUENTA.some((m) => activo(pathname, m.match));
  useEffect(() => {
    if (!mas) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbiertoEn(null); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [mas]);
  return (
    <>
      {mas ? <div className="clp-tabbar-fondo" onClick={() => setMas(false)} aria-hidden="true" /> : null}
      {mas ? (
        <ul id="clp-tabbar-mas" className="clp-tabbar-mas" aria-label="Más opciones">
          {MENU_CUENTA.map((m) => (
            <li key={m.id}>
              <Link href={m.href} className={activo(pathname, m.match) ? "activa" : ""} aria-current={activo(pathname, m.match) ? "page" : undefined}>
                <m.icon aria-hidden />{m.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <nav className="clp-tabbar" aria-label="Menú principal">
        {MENU_PRINCIPAL.map((m) => (
          <Link key={m.id} href={m.href} className={`clp-tabbar-i ${activo(pathname, m.match) ? "activa" : ""}`} aria-current={activo(pathname, m.match) ? "page" : undefined}>
            <m.icon aria-hidden /><span>{m.id === "home" ? "Inicio" : m.label}</span>
          </Link>
        ))}
        <button type="button" className={`clp-tabbar-i ${enCuenta || mas ? "activa" : ""}`} aria-expanded={mas} aria-controls="clp-tabbar-mas" onClick={() => setMas((v) => !v)}>
          <Ellipsis aria-hidden /><span>Más</span>
        </button>
      </nav>
    </>
  );
}

export function SidebarMenuContent() {
  const pathname = usePathname();

  const isActive = (match: string) => activo(pathname, match);

  const renderItem = (item: MenuLink) => (
    <MenuItem
      key={item.id}
      href={item.href}
      label={item.label}
      icon={item.icon}
      isActive={isActive(item.match)}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Celular: una sola fila horizontal. Desde tablet: dos cápsulas, arriba y abajo. */}
      <div className="flex min-h-0 flex-1 gap-1 overflow-x-auto px-4 py-2 sm:flex-col sm:justify-between sm:gap-3 sm:overflow-visible sm:px-0 sm:pt-(--clp-capsula-arriba) sm:pb-(--clp-capsula-abajo)">
        <ul className="clp-capsula clp-capsula-principal flex max-sm:shrink-0 max-sm:gap-1" aria-label="Módulos">
          {MENU_PRINCIPAL.map(renderItem)}
        </ul>
        <ul className="clp-capsula clp-capsula-cuenta flex shrink-0 max-sm:gap-1" aria-label="Cuenta">
          {MENU_CUENTA.map(renderItem)}
        </ul>
      </div>
    </div>
  );
}
