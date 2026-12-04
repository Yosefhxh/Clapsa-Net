"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { TriangleAlert } from "@/shared/components/ui/iconos";

export interface OpcionesConfirmar {
  titulo: string;
  texto: string;
  ok: string;
  peligro?: boolean;
  /** Pide además un texto obligatorio (por ejemplo, el motivo de un rechazo). */
  campo?: { etiqueta: string; placeholder?: string; minimo?: number };
}

/** Responde false si se cancela; con `campo`, el texto escrito. */
type Pedir = (o: OpcionesConfirmar) => Promise<boolean | string>;
const ContextoConfirmar = createContext<Pedir>(async () => false);

/** Confirmación con el estilo del sistema (en lugar del confirm del navegador). */
export function ConfirmarProvider({ children }: { children: ReactNode }) {
  const [pendiente, setPendiente] = useState<(OpcionesConfirmar & { resolver: (v: boolean | string) => void }) | null>(null);
  const [texto, setTexto] = useState("");
  const [visible, setVisible] = useState(false);
  const si = useRef<HTMLButtonElement>(null);

  const actual = useRef<((v: boolean | string) => void) | null>(null);

  const pedir = useCallback<Pedir>((o) => new Promise((resolver) => {
    actual.current = resolver;
    setTexto("");
    setPendiente({ ...o, resolver });
  }), []);

  const terminar = useCallback((valor: boolean | string) => {
    const resolver = actual.current;
    actual.current = null;
    setVisible(false);
    resolver?.(valor);
    setTimeout(() => setPendiente(null), 200);
  }, []);

  useEffect(() => {
    if (!pendiente) return;
    const raf = requestAnimationFrame(() => { setVisible(true); (document.getElementById("clp-cf-campo") ?? si.current)?.focus(); });
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); terminar(false); } };
    document.addEventListener("keydown", tecla, true);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("keydown", tecla, true); };
  }, [pendiente, terminar]);

  return (
    <ContextoConfirmar.Provider value={pedir}>
      {children}
      {pendiente
        ? createPortal(
            <div className={`clp-cf-fondo ${visible ? "on" : ""}`} onClick={(e) => { if (e.target === e.currentTarget) terminar(false); }}>
              <div className="clp-cf" role="alertdialog" aria-modal="true" aria-labelledby="clp-cf-t" aria-describedby="clp-cf-d">
                <div className={`clp-cf-ico ${pendiente.peligro ? "peligro" : ""}`}>{pendiente.peligro ? <TriangleAlert aria-hidden /> : <Check aria-hidden />}</div>
                <h3 id="clp-cf-t">{pendiente.titulo}</h3>
                <p id="clp-cf-d">{pendiente.texto}</p>
                {pendiente.campo ? (
                  <label className="clp-cf-campo">
                    <span>{pendiente.campo.etiqueta} <em>*</em></span>
                    <textarea id="clp-cf-campo" className="clp-input" rows={3} maxLength={300} value={texto} placeholder={pendiente.campo.placeholder} onChange={(e) => setTexto(e.target.value)} />
                  </label>
                ) : null}
                <div className="clp-cf-acc">
                  <button type="button" className="clp-btn clp-btn-secondary" onClick={() => terminar(false)}>Cancelar</button>
                  <button ref={si} type="button" className={`clp-btn ${pendiente.peligro ? "clp-btn-danger" : "clp-btn-primary"}`}
                    disabled={!!pendiente.campo && texto.trim().length < (pendiente.campo.minimo ?? 1)} onClick={() => terminar(pendiente.campo ? texto.trim() : true)}>{pendiente.ok}</button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </ContextoConfirmar.Provider>
  );
}

/** Confirmación simple: true si se acepta. */
export function useConfirmar() {
  const pedir = useContext(ContextoConfirmar);
  return useCallback(async (o: Omit<OpcionesConfirmar, "campo">) => (await pedir(o)) === true, [pedir]);
}

/** Confirmación con un texto obligatorio: el texto escrito, o null si se cancela. */
export function usePedirTexto() {
  const pedir = useContext(ContextoConfirmar);
  return useCallback(async (o: OpcionesConfirmar & { campo: NonNullable<OpcionesConfirmar["campo"]> }) => { const r = await pedir(o); return typeof r === "string" ? r : null; }, [pedir]);
}
