"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { PerfilCapsula } from "@/features/session";
import { BrandMark } from "./BrandMark";
import { aterrizarLogo } from "@/shared/utils/logoViajero";

interface HeaderProps {
  className?: string;
}

export function Header({ className = "" }: HeaderProps) {
  const marca = useRef<HTMLAnchorElement>(null);
  // Al llegar desde el inicio de sesión, el logo aterriza aquí y el resto del sistema aparece detrás.
  useEffect(() => {
    if (!aterrizarLogo(marca.current?.querySelector<HTMLElement>(":scope > div") ?? null, "entrar", 150)) return;
    const piezas: [Element | null, string][] = [
      [document.querySelector(".clp-capsula-principal")?.parentElement ?? null, "translateX(-14px)"],
      [document.querySelector(".clp-perfil-btn"), "scale(.9)"],
      [document.querySelector("main > div"), "translateY(12px)"],
    ];
    piezas.forEach(([el, desde], i) => el?.animate([{ opacity: 0, transform: desde }, { opacity: 1, transform: "none" }], { duration: 520, delay: 360 + i * 40, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "backwards" }));
  }, []);

  return (
    <header
      className={`clp-header sticky top-0 z-40 flex h-[4.5rem] w-full shrink-0 items-center justify-between px-4 sm:h-20 sm:px-6 md:px-[50px] ${className}`}
    >
      {/* Zona izquierda: Contenedor estilizado del logotipo institucional (CLAPSA | LMT del Pacífico) */}
      <div className="flex items-center">
        <Link
          ref={marca}
          href="/"
          className="group inline-flex items-center rounded-lg transition-opacity hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-white/40 py-1"
          aria-label="Ir a inicio de CLAPSA"
        >
          <BrandMark size="header" />
        </Link>
      </div>

      {/* Zona central: Espacio limpio (se excluyen enlaces de navegación y botón de cotización) */}
      <div className="flex-1" />

      {/* Zona derecha: Elementos funcionales de autenticación y gestión de sesión */}
      <div className="flex items-center gap-3">
        <PerfilCapsula />
      </div>
    </header>
  );
}

