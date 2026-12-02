// components/Sidebar.tsx
"use client";

import { BarraInferior, SidebarMenuContent } from "./SidebarMenuContent";

export function Sidebar() {
  return (
    <>
      {/* Desde tableta: menú lateral solo con íconos. En celular: barra fija abajo. */}
      <div className="clp-nav hidden shrink-0 flex-col sm:relative sm:z-30 sm:my-3 sm:ml-[18px] sm:flex lg:ml-7 sm:w-[68px]">
        <SidebarMenuContent />
      </div>
      <div className="order-last shrink-0 sm:hidden"><BarraInferior /></div>
    </>
  );
}