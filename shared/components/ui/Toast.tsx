"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";

type TipoAviso = "ok" | "error";
interface Aviso { id: number; texto: string; tipo: TipoAviso; saliendo?: boolean }

const ToastContext = createContext<(texto: string, tipo?: TipoAviso) => void>(() => undefined);

/** Avisos breves de confirmación o error en la parte inferior de la pantalla. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const siguiente = useRef(0);

  const avisar = useCallback((texto: string, tipo: TipoAviso = "ok") => {
    const id = ++siguiente.current;
    // Como en la maqueta, el aviso nuevo reemplaza al anterior en lugar de apilarse.
    setAvisos([{ id, texto, tipo }]);
    // Se queda 3.2 s (los errores 6 s), sale bajando en 0.22 s y luego se quita.
    const visible = tipo === "error" ? 6000 : 3200;
    setTimeout(() => setAvisos((a) => a.map((x) => (x.id === id ? { ...x, saliendo: true } : x))), visible);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), visible + 240);
  }, []);

  // Mismo lugar que el aviso de eliminar: dentro del recuadro claro, centrado sobre el contenido, a 20 px de su borde inferior.
  const zona = useRef<HTMLDivElement>(null);
  const hayAviso = avisos.length > 0;
  useLayoutEffect(() => {
    if (!hayAviso) return;
    const colocar = () => {
      const r = document.querySelector("main")?.getBoundingClientRect();
      const el = zona.current;
      if (!el) return;
      el.style.left = `${r ? r.left + r.width / 2 : innerWidth / 2}px`;
      el.style.bottom = `${r ? innerHeight - r.bottom + 20 : 24}px`;
    };
    colocar();
    window.addEventListener("resize", colocar);
    return () => window.removeEventListener("resize", colocar);
  }, [hayAviso]);

  return (
    <ToastContext.Provider value={avisar}>
      {children}
      <div ref={zona} className="clp-toasts" role="status" aria-live="polite">
        {avisos.map((a) => (
          // Misma cápsula que el aviso de eliminar: círculo verde con palomita (o rojo con «!») y el texto.
          <div key={a.id} className={`clp-toast ${a.tipo === "error" ? "clp-toast-error" : ""} ${a.saliendo ? "saliendo" : ""}`}>
            <span className="clp-elim-ico" aria-hidden>{a.tipo === "error" ? <b>!</b> : <Check />}</span>
            <span className="clp-elim-tx"><b>{a.texto}</b></span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
