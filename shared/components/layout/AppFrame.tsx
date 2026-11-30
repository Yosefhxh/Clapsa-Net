"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/shared/components/sidebar/Sidebar";
import { useSession } from "@/features/session";
import { ToastProvider } from "@/shared/components/ui/Toast";
import { ConfirmarProvider } from "@/shared/components/ui/Confirmar";
import { Header } from "./Header";

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useSession();
  const enLogin = pathname === "/login";

  // La cookie existe pero la sesión ya no es válida (vencida o usuario desactivado): se limpia.
  useEffect(() => {
    if (!enLogin && !user) window.location.replace("/api/sesion/salir");
  }, [enLogin, user]);

  if (enLogin) return <>{children}</>;
  if (!user) return null;

  return (
    <ToastProvider>
    <ConfirmarProvider>
    <div className="clp-marino flex h-screen flex-col overflow-hidden">
      <Header />
      {/* Desde tablet la pantalla clara contiene también el menú; en celular solo el contenido. */}
      <div className="flex min-h-0 flex-1 flex-col sm:clp-pantalla sm:mx-5 sm:mb-5 sm:flex-row sm:overflow-hidden sm:bg-lienzo lg:mx-8 lg:mb-8">
        <Sidebar />
        <main className="max-sm:clp-pantalla min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-6 max-sm:m-2 max-sm:bg-lienzo sm:pl-[18px] sm:pr-5 lg:pl-7 lg:pr-8 lg:pt-8 lg:pb-7">
          <div className="w-full">{children}</div>
        </main>
      </div>
    </div>
    </ConfirmarProvider>
    </ToastProvider>
  );
}
