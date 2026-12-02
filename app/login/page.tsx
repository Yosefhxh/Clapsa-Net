"use client";

import { useEffect, useRef, useState } from "react";
import { useLogin } from "@/features/session";
import { BrandMark } from "@/shared/components/layout/BrandMark";
import { abrirCortina, aterrizando, aterrizarLogo, cerrarCortina, despegarLogo } from "@/shared/utils/logoViajero";

const IcoCorreo = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>
);
const IcoCandado = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
);
const IcoOjo = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" /><circle cx="12" cy="12" r="3" /></svg>
);
const IcoOjoTachado = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" /><path d="m2 2 20 20" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /></svg>
);
const IcoFlecha = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
);

export default function LoginPage() {
  const marca = useRef<HTMLDivElement>(null);
  const [saliendo, setSaliendo] = useState(false);
  // Al entrar, el logo despega hacia el encabezado y la tarjeta se desvanece.
  const { form, errors, isSubmitting, updateField, submitLogin } = useLogin(() => {
    // El fondo se queda azul: una cortina azul cubre el paso al sistema mientras el logo vuela al encabezado.
    abrirCortina();
    despegarLogo(marca.current?.querySelector<HTMLElement>(":scope > div") ?? null, "entrar");
    setSaliendo(true);
  });
  const [verPass, setVerPass] = useState(false);
  /** Entrada suave: el fondo aparece y la tarjeta sube a su lugar (si viene de cerrar sesión, el logo aterriza aquí). */
  const [on, setOn] = useState(false);
  /** Llega desde cerrar sesión: el fondo azul ya está (sin desvanecido) y la tarjeta sube cuando se va la cortina. */
  // Solo en el navegador y al llegar navegando desde el sistema (en una carga normal no hay viaje pendiente).
  const [llega] = useState(() => typeof window !== "undefined" && (window.__clpViaje?.sentido === "salir" || aterrizando("salir")));
  useEffect(() => {
    const vuela = aterrizarLogo(marca.current?.querySelector<HTMLElement>(":scope > div") ?? null, "salir", 100) || aterrizando("salir");
    // El logo baja en 0.1 s + 0.7 s; al aterrizar se retira la cortina (mismo azul) y entra la tarjeta.
    cerrarCortina(vuela ? 800 : 0);
    const t = setTimeout(() => setOn(true), vuela ? 820 : 16);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className={`clp-login clp-lg ${on ? "on" : ""} ${llega ? "llega" : ""} ${saliendo ? "saliendo" : ""}`}>
      <div className="clp-lg-grid">
        <section className="clp-lg-marca" ref={marca}>
          <BrandMark size="login" />
          <h1>Control de Tráficos</h1>
          <p>Estatus y tiempos de cada importación y exportación</p>
        </section>

        <form
          className="clp-lg-card"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submitLogin();
          }}
        >
          <h2>Iniciar Sesión</h2>
          <p className="clp-lg-sub">Ingresa con tu cuenta de CLAPSA NET</p>
          {errors.general ? <div className="clp-alert mt-4 text-sm font-medium text-red-700">{errors.general}</div> : null}
          <div className="clp-lg-campos">
            <div className={errors.correo ? "con-error" : ""}>
              <label htmlFor="correo">Correo Electrónico</label>
              <div className="clp-lg-in">
                <IcoCorreo />
                <input id="correo" type="email" autoComplete="username" value={form.correo} onChange={(e) => updateField("correo", e.target.value)} placeholder="usuario@empresa.com" />
              </div>
              {errors.correo ? <p className="clp-lg-err">{errors.correo}</p> : null}
            </div>
            <div className={errors.password ? "con-error" : ""}>
              <label htmlFor="password">Contraseña</label>
              <div className="clp-lg-in">
                <IcoCandado />
                <input id="password" className="con-ojo" type={verPass ? "text" : "password"} autoComplete="current-password" value={form.password} onChange={(e) => updateField("password", e.target.value)} placeholder="••••••••" />
                <button type="button" className="clp-lg-ojo" aria-label={verPass ? "Ocultar contraseña" : "Mostrar contraseña"} title={verPass ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={verPass} onClick={() => setVerPass((v) => !v)}>
                  {verPass ? <IcoOjoTachado /> : <IcoOjo />}
                </button>
              </div>
              {errors.password ? <p className="clp-lg-err">{errors.password}</p> : null}
            </div>
            <button type="submit" className="clp-lg-entrar" disabled={isSubmitting}>
              {isSubmitting ? <span className="clp-spin" aria-hidden /> : null}
              <span>Entrar</span>
              {isSubmitting ? null : <IcoFlecha />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
