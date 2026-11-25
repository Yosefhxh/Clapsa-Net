"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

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
    // Se queda 3.2 s (los errores 6 s), sale bajando en 0.2 s y luego se quita.
    const visible = tipo === "error" ? 6000 : 3200;
    setTimeout(() => setAvisos((a) => a.map((x) => (x.id === id ? { ...x, saliendo: true } : x))), visible);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), visible + 220);
  }, []);

  return (
    <ToastContext.Provider value={avisar}>
      {children}
      <div className="clp-toasts" role="status" aria-live="polite">
        {avisos.map((a) => (
          <div key={a.id} className={`clp-toast ${a.tipo === "error" ? "clp-toast-error" : ""} ${a.saliendo ? "saliendo" : ""}`}>
            <span>{a.texto}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
