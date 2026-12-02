"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { PerfilCapsula } from "@/features/session";
import { BrandMark } from "./BrandMark";
import { aterrizando, aterrizarLogo, cerrarCortina } from "@/shared/utils/logoViajero";

interface HeaderProps {
  className?: string;
}

export function Header({ className = "" }: HeaderProps) {
  const marca = useRef<HTMLAnchorElement>(null);
  // Al llegar desde el inicio de sesión, el logo aterriza aquí y el resto del sistema aparece detrás.
  useEffect(() => {
    if (!aterrizarLogo(marca.current?.querySelector<HTMLElement>(":scope > div") ?? null, "entrar", 150) && !aterrizando("entrar")) { cerrarCortina(0); return; }
    // El logo vuela sobre la cortina azul (0.15 s + 0.7 s). Al aterrizar, y ya sin esqueletos de carga detrás
    // (espera hasta 1.2 s más), la cortina se desvanece y el sistema, ya completo, hace un desplazamiento suave.
    const piezas: [Element | null, string][] = [
      [document.querySelector(".clp-capsula-principal")?.parentElement ?? null, "translateX(-10px)"],
      [document.querySelector(".clp-perfil-btn"), "scale(.94)"],
      [document.querySelector("main > div"), "translateY(10px)"],
    ];
    const inicio = performance.now();
    let t: ReturnType<typeof setTimeout>;
    const revisar = () => {
      const pasado = performance.now() - inicio;
      const cargando = document.querySelector(".clp-esq-copia:not(.clp-esq-oculto)") != null;
      if (pasado < 850 || (cargando && pasado < 2050)) { t = setTimeout(revisar, 50); return; }
      cerrarCortina(0);
      piezas.forEach(([el, desde], i) => el?.animate([{ opacity: 0.55, transform: desde }, { opacity: 1, transform: "none" }], { duration: 560, delay: i * 50, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "backwards" }));
    };
    t = setTimeout(revisar, 50);
    return () => clearTimeout(t);
  }, []);

  return (
    <header
      className={`clp-header sticky top-0 z-40 flex h-[4.5rem] w-full shrink-0 items-center justify-between px-4 sm:h-16 sm:px-5 lg:px-8 ${className}`}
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

