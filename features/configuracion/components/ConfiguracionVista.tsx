"use client";

import { useState, type ReactNode } from "react";
import { Check, FileCheck, Plus } from "lucide-react";
import { Eye, Pencil, Shield } from "@/shared/components/ui/iconos";
import type { TipoUsuario } from "@prisma/client";
import { catalogoDocumentos } from "@/features/operaciones/domain/etapas";
import { useSession } from "@/features/session";
import { LISTA_PERMISOS, PERMISOS, PERMISOS_BASE, PERMISOS_FIJOS, type Permiso } from "@/shared/auth/permisos";
import { useAccion } from "@/shared/hooks/useAccion";
import { ETIQUETA_MEDIO } from "@/features/operaciones/types/vistas";
import {
  activarAduanaAction, activarAlertaAction, activarClaveAction, agregarAduanaAction, agregarClaveAction,
  guardarAgenciaAction, guardarPermisoRolAction,
} from "../actions";

export interface DatosConfiguracion {
  agencia: { razonSocial: string; rfc: string | null; agenteAduanal: string | null; patente: string | null; honorariosBase: number; ivaHonorarios: number };
  aduanas: { id: number; clave: string; nombre: string; activa: boolean }[];
  claves: { clave: string; descripcion: string; aplicaImpo: boolean; aplicaExpo: boolean; activa: boolean }[];
  alertas: { clave: string; nombre: string; descripcion: string; activa: boolean }[];
  /** Permisos efectivos de cada rol y cuántos usuarios tiene. */
  roles: Record<TipoUsuario, { permisos: Permiso[]; usuarios: number }>;
  prefijoFolio: string;
}

type Seccion = "agencia" | "proceso" | "documentos" | "catalogos" | "alertas" | "cuenta" | "roles";
const SECCIONES: { id: Seccion; titulo: string; detalle: string }[] = [
  { id: "agencia", titulo: "Agencia Aduanal", detalle: "Patente, agente y aduanas" },
  { id: "documentos", titulo: "Documentos", detalle: "Lo que pide cada etapa" },
  { id: "catalogos", titulo: "Catálogos Aduaneros", detalle: "Claves y medios de transporte" },
  { id: "alertas", titulo: "Alertas y Avisos", detalle: "Qué se avisa en el Home" },
  { id: "cuenta", titulo: "Cuenta de Gastos", detalle: "Honorarios e IVA" },
  { id: "roles", titulo: "Roles y Permisos", detalle: "Quién puede hacer qué" },
];

const ROLES: { id: TipoUsuario; nombre: string; descripcion: string; icono: ReactNode }[] = [
  { id: "ADMIN", nombre: "Administrador", descripcion: "Usuarios, configuración y operación.", icono: <Shield aria-hidden /> },
  { id: "OPERADOR", nombre: "Operador", descripcion: "Opera el despacho día a día.", icono: <Pencil aria-hidden /> },
  { id: "CUMPLIMIENTO", nombre: "Cumplimiento", descripcion: "Aprueba los documentos.", icono: <FileCheck aria-hidden /> },
  { id: "CONSULTA", nombre: "Consulta", descripcion: "Solo puede ver la información.", icono: <Eye aria-hidden /> },
];

function Interruptor({ activo, onChange, disabled, etiqueta }: { activo: boolean; onChange: (v: boolean) => void; disabled?: boolean; etiqueta: string }) {
  return (
    <button type="button" className="clp-sw-btn" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={disabled} onClick={() => onChange(!activo)}>
      <span className={`clp-sw ${activo ? "on" : ""}`} />
    </button>
  );
}

function Tarjeta({ titulo, texto, children, accion, className = "" }: { titulo: ReactNode; texto?: string; children: ReactNode; accion?: ReactNode; className?: string }) {
  return (
    <section className={`clp-card clp-cfg-card ${className}`}>
      <h3>{titulo}{accion}</h3>
      {texto ? <p>{texto}</p> : null}
      {children}
    </section>
  );
}

const Campo = ({ etiqueta, children, mono }: { etiqueta: string; children: ReactNode; mono?: boolean }) => (
  <div className="clp-cfg-campo"><small>{etiqueta}</small><span className={mono ? "clp-mono" : ""}>{children}</span></div>
);
const porCapturar = (v: string | null) => v || <span className="clp-cfg-tenue">Por capturar</span>;

function Agencia({ datos, prefijoFolio, editable }: { datos: DatosConfiguracion["agencia"]; prefijoFolio: string; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const inicial = { ...datos, rfc: datos.rfc ?? "", agenteAduanal: datos.agenteAduanal ?? "", patente: datos.patente ?? "", honorariosBase: String(datos.honorariosBase), ivaHonorarios: String(datos.ivaHonorarios) };
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState(inicial);
  const campo = (k: "razonSocial" | "rfc" | "agenteAduanal" | "patente", etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="clp-rf">
      <label htmlFor={`ag-${k}`}>{etiqueta}</label>
      <input id={`ag-${k}`} className="clp-rc-input" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />
    </div>
  );
  return (
    <Tarjeta
      titulo="Datos de la Agencia"
      texto="Aparecen en la operación, el pedimento y la cuenta de gastos."
      accion={editable && !editando ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => { setForm(inicial); setEditando(true); }}><Pencil className="h-4 w-4" />Editar</button> : null}
    >
      {editando ? (
        <>
          <div className="clp-cfg-form">
            {campo("razonSocial", "Razón social")}
            {campo("rfc", "RFC de la agencia", { className: "clp-rc-input clp-mono uppercase", maxLength: 13 })}
            {campo("agenteAduanal", "Agente aduanal")}
            {campo("patente", "Patente", { className: "clp-rc-input clp-mono", maxLength: 4, inputMode: "numeric" })}
          </div>
          <div className="clp-cfg-acc">
            <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setEditando(false)} disabled={pendiente}>Cancelar</button>
            <button type="button" className="clp-btn clp-btn-primary" disabled={pendiente || JSON.stringify(form) === JSON.stringify(inicial)} onClick={() => ejecutar(() => guardarAgenciaAction(form), (ok) => ok && setEditando(false))}>
              {pendiente ? <span className="clp-rd-spin clp-rd-spin-blanco" aria-hidden /> : <Check className="h-4 w-4" />}Guardar
            </button>
          </div>
        </>
      ) : (
        <div className="clp-cfg-campos">
          <Campo etiqueta="Razón Social">{datos.razonSocial}</Campo>
          <Campo etiqueta="RFC de la agencia" mono={!!datos.rfc}>{porCapturar(datos.rfc)}</Campo>
          <Campo etiqueta="Agente Aduanal">{porCapturar(datos.agenteAduanal)}</Campo>
          <Campo etiqueta="Patente" mono={!!datos.patente}>{porCapturar(datos.patente)}</Campo>
          <Campo etiqueta="Formato de Folios" mono>{prefijoFolio}</Campo>
        </div>
      )}
    </Tarjeta>
  );
}

function Aduanas({ aduanas, editable }: { aduanas: DatosConfiguracion["aduanas"]; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const [agregando, setAgregando] = useState(false);
  const [nueva, setNueva] = useState({ clave: "", nombre: "" });
  return (
    <Tarjeta
      titulo="Aduanas Donde Opera"
      texto="Solo las activas aparecen al crear una operación y al registrar la cobertura de un proveedor."
      accion={editable && !agregando ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => setAgregando(true)}><Plus className="h-4 w-4" />Agregar Aduana</button> : null}
    >
      {agregando ? (
        <form className="clp-cfg-alta" onSubmit={(e) => { e.preventDefault(); ejecutar(() => agregarAduanaAction(nueva), (ok) => { if (ok) { setNueva({ clave: "", nombre: "" }); setAgregando(false); } }); }}>
          <div className="clp-rf"><label htmlFor="ad-clave">Clave</label><input id="ad-clave" className="clp-rc-input clp-mono w-24" maxLength={3} inputMode="numeric" value={nueva.clave} onChange={(e) => setNueva({ ...nueva, clave: e.target.value.replace(/\D/g, "") })} autoFocus /></div>
          <div className="clp-rf flex-1"><label htmlFor="ad-nombre">Nombre</label><input id="ad-nombre" className="clp-rc-input" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></div>
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setAgregando(false)}>Cancelar</button>
          <button type="submit" className="clp-btn clp-btn-primary" disabled={pendiente || !nueva.clave || !nueva.nombre.trim()}><Plus className="h-4 w-4" />Agregar</button>
        </form>
      ) : null}
      <div className="clp-cfg-tabla">
        <table>
          <thead><tr><th>Clave</th><th>Aduana</th><th className="der">Activa</th></tr></thead>
          <tbody>
            {aduanas.map((a) => (
              <tr key={a.id}><td className="clp-mono">{a.clave}</td><td>{a.nombre}</td><td className="der"><Interruptor etiqueta={`Activar ${a.nombre}`} activo={a.activa} disabled={!editable || pendiente} onChange={(v) => ejecutar(() => activarAduanaAction(a.id, v))} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Tarjeta>
  );
}

/** Documentos que pide cada etapa del proceso (solo lectura: son las mismas reglas que Proceso). */
function DocumentosEtapas() {
  const [tipo, setTipo] = useState<"IMPO" | "EXPO">("IMPO");
  const etapas = catalogoDocumentos(tipo);
  return (
    <Tarjeta
      titulo="Documentos por Etapa"
      texto="Lo que pide cada etapa del proceso al operar. Los obligatorios se piden para completar la etapa; los demás se pueden subir si se tienen."
      accion={
        <span className="clp-rc-seg clp-cfg-seg" role="group" aria-label="Tipo de Operación">
          <button type="button" aria-pressed={tipo === "IMPO"} onClick={() => setTipo("IMPO")}>Importación</button>
          <button type="button" aria-pressed={tipo === "EXPO"} onClick={() => setTipo("EXPO")}>Exportación</button>
        </span>
      }
    >
      <div className="clp-cfg-tabla">
        <table>
          <thead><tr><th>Etapa</th><th>Documento</th><th>Requisito</th><th>Formatos</th></tr></thead>
          <tbody>
            {etapas.map(({ etapa, docs }, i) => docs.map((d, j) => (
              <tr key={`${tipo}-${etapa.k}-${d.cat}`} className={j === 0 ? "clp-cfg-grupo" : ""}>
                {j === 0 ? <td rowSpan={docs.length} className="nowrap"><b>{i + 1} · {etapa.n}</b></td> : null}
                <td>{d.nombre}</td>
                <td><span className={`clp-cfg-req ${d.obligatorio ? "obligatorio" : d.requisito === "Opcional" ? "no_aplica" : "si_aplica"}`}>{d.requisito}</span></td>
                <td className="clp-cfg-tenue nowrap">{d.formato}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <p className="clp-cfg-nota">Para cambiar qué pide una etapa hay que ajustar el proceso del sistema; aquí solo se consulta.</p>
    </Tarjeta>
  );
}

function Claves({ claves, editable }: { claves: DatosConfiguracion["claves"]; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const [agregando, setAgregando] = useState(false);
  const vacia = { clave: "", descripcion: "", aplicaImpo: true, aplicaExpo: false };
  const [nueva, setNueva] = useState(vacia);
  return (
    <Tarjeta
      titulo="Claves de Pedimento"
      texto="La operación solo deja elegir las claves activas que aplican a su tipo."
      accion={editable && !agregando ? <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => setAgregando(true)}><Plus className="h-4 w-4" />Agregar Clave</button> : null}
    >
      {agregando ? (
        <form className="clp-cfg-alta" onSubmit={(e) => { e.preventDefault(); ejecutar(() => agregarClaveAction(nueva), (ok) => { if (ok) { setNueva(vacia); setAgregando(false); } }); }}>
          <div className="clp-rf"><label htmlFor="cv-clave">Clave</label><input id="cv-clave" className="clp-rc-input clp-mono w-20 uppercase" maxLength={2} value={nueva.clave} onChange={(e) => setNueva({ ...nueva, clave: e.target.value })} autoFocus /></div>
          <div className="clp-rf min-w-[12rem] flex-1"><label htmlFor="cv-desc">Descripción</label><input id="cv-desc" className="clp-rc-input" value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></div>
          <label className="clp-cfg-check"><input type="checkbox" checked={nueva.aplicaImpo} onChange={(e) => setNueva({ ...nueva, aplicaImpo: e.target.checked })} />IMPO</label>
          <label className="clp-cfg-check"><input type="checkbox" checked={nueva.aplicaExpo} onChange={(e) => setNueva({ ...nueva, aplicaExpo: e.target.checked })} />EXPO</label>
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => setAgregando(false)}>Cancelar</button>
          <button type="submit" className="clp-btn clp-btn-primary" disabled={pendiente || nueva.clave.length !== 2 || !nueva.descripcion.trim()}><Plus className="h-4 w-4" />Agregar</button>
        </form>
      ) : null}
      <div className="clp-cfg-tabla">
        <table>
          <thead><tr><th>Clave</th><th>Descripción</th><th>Tipo</th><th className="der">Activa</th></tr></thead>
          <tbody>
            {claves.map((c) => (
              <tr key={c.clave}><td className="clp-mono font-semibold">{c.clave}</td><td>{c.descripcion}</td><td>{[c.aplicaImpo && "IMPO", c.aplicaExpo && "EXPO"].filter(Boolean).join(" / ")}</td>
                <td className="der"><Interruptor etiqueta={`Activar ${c.clave}`} activo={c.activa} disabled={!editable || pendiente} onChange={(v) => ejecutar(() => activarClaveAction(c.clave, v))} /></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Tarjeta>
  );
}

function Roles({ roles, editable }: { roles: DatosConfiguracion["roles"]; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const [sel, setSel] = useState<TipoUsuario>("OPERADOR");
  const total = LISTA_PERMISOS.length;
  const grupos = [...new Set(LISTA_PERMISOS.map((p) => PERMISOS[p].grupo))];
  const rol = ROLES.find((r) => r.id === sel)!;
  return (
    <>
      <div className="clp-rol-picker" role="radiogroup" aria-label="Rol">
        {ROLES.map((r) => {
          const n = roles[r.id].permisos.length;
          return (
            <button key={r.id} type="button" className="clp-rol-op" role="radio" aria-checked={r.id === sel} onClick={() => setSel(r.id)}>
              <span className="clp-rol-ico">{r.icono}</span><b>{r.nombre}</b><small>{r.descripcion}</small>
              <span className="clp-rol-meta"><span>{roles[r.id].usuarios} usuario{roles[r.id].usuarios === 1 ? "" : "s"}</span><span className="clp-rol-anillo" style={{ "--p": (n / total) * 100 } as React.CSSProperties}>{n}/{total}</span></span>
            </button>
          );
        })}
      </div>
      <section className="clp-card clp-cfg-card clp-perm-card">
        <h3>Permisos de {rol.nombre}{sel === "ADMIN" ? <span className="clp-cfg-tenue clp-perm-nota">El administrador conserva todos los permisos menos aprobar documentos</span> : !editable ? <span className="clp-cfg-tenue clp-perm-nota">Solo un administrador puede cambiarlos</span> : null}</h3>
        {grupos.map((g) => (
          <div key={g} className="clp-perm-g">
            <div className="clp-perm-gt">{g}</div>
            {LISTA_PERMISOS.filter((p) => PERMISOS[p].grupo === g).map((p) => {
              const base = PERMISOS_BASE.includes(p), fijo = PERMISOS_FIJOS.includes(p);
              const activo = roles[sel].permisos.includes(p);
              return (
                <div key={p} className="clp-perm-row">
                  <div><b>{PERMISOS[p].nombre}</b><small>{PERMISOS[p].descripcion}{base ? " Siempre activo." : fijo ? (p === "documentos.aprobar" ? " Solo Cumplimiento." : " Solo Administrador.") : ""}</small></div>
                  <Interruptor etiqueta={`${PERMISOS[p].nombre} para ${rol.nombre}`} activo={activo} disabled={!editable || sel === "ADMIN" || base || fijo || pendiente} onChange={(v) => ejecutar(() => guardarPermisoRolAction(sel, p, v))} />
                </div>
              );
            })}
          </div>
        ))}
        <p className="clp-cfg-nota">Los cambios aplican de inmediato: el servidor revisa estos permisos en cada acción. El rol de cada persona se cambia en Usuarios.</p>
      </section>
    </>
  );
}

/**
 * Esqueleto de Configuración: el menú de secciones es el real y la primera sección (Agencia) muestra
 * sus dos tarjetas con títulos; solo los datos esperan.
 */
export function ConfiguracionEsqueleto() {
  return (
    <div className="clp-cfg-pagina clp-esq-raiz" aria-busy="true" aria-label="Cargando Configuración">
      <div className="clp-page-head"><h1 className="clp-page-title">Configuración</h1></div>
      <div className="clp-cfg">
        <nav className="clp-card clp-cfg-nav" aria-hidden="true" inert>
          {SECCIONES.map((s, i) => <button key={s.id} type="button" aria-current={i === 0}>{s.titulo}<small>{s.detalle}</small></button>)}
        </nav>
        <div className="clp-cfg-body clp-esq">
          <section className="clp-card clp-cfg-card">
            <h3>Datos de la Agencia</h3>
            <p>Aparecen en la operación, el pedimento y la cuenta de gastos.</p>
            <div className="clp-cfg-campos">{Array.from({ length: 5 }, (_, k) => <div key={k} className="clp-cfg-campo"><i className="et" /><i className="va" /></div>)}</div>
          </section>
          <section className="clp-card clp-cfg-card">
            <h3>Aduanas Donde Opera</h3>
            <p>Solo las activas aparecen al crear una operación y al registrar la cobertura de un proveedor.</p>
            <div className="clp-cfg-esq-filas">{Array.from({ length: 5 }, (_, k) => <i key={k} />)}</div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function ConfiguracionVista({ datos }: { datos: DatosConfiguracion }) {
  const { puede, user } = useSession();
  const editable = puede("configuracion.editar");
  const alertas = useAccion();
  const [seccion, setSeccion] = useState<Seccion>("agencia");

  return (
    <div className="clp-cfg-pagina">
      <div className="clp-page-head">
        <h1 className="clp-page-title">Configuración</h1>
        {editable ? null : <p className="clp-page-sub mt-0.5 text-sm">Solo un administrador puede cambiar la configuración.</p>}
      </div>
      <div className="clp-cfg">
        <nav className="clp-card clp-cfg-nav" aria-label="Secciones de Configuración">
          {SECCIONES.map((s) => (
            <button key={s.id} type="button" aria-current={seccion === s.id} onClick={() => setSeccion(s.id)}>
              {s.titulo}<small>{s.detalle}</small>
            </button>
          ))}
        </nav>

        <div className="clp-cfg-body" key={seccion}>
          {seccion === "agencia" ? <><Agencia datos={datos.agencia} prefijoFolio={datos.prefijoFolio} editable={editable} /><Aduanas aduanas={datos.aduanas} editable={editable} /></> : null}
          {seccion === "documentos" ? <DocumentosEtapas /> : null}
          {seccion === "catalogos" ? (
            <>
              <Claves claves={datos.claves} editable={editable} />
              <Tarjeta titulo="Otros Catálogos" texto="Listas que alimentan los campos de la operación.">
                <div className="clp-cfg-campos"><Campo etiqueta="Medios de Transporte">{Object.values(ETIQUETA_MEDIO).join(" · ")}</Campo></div>
              </Tarjeta>
            </>
          ) : null}
          {seccion === "alertas" ? (
            <Tarjeta titulo="Alertas Automáticas" texto="Las alertas activas aparecen en “Pendientes de hoy” del Home.">
              <div className="clp-cfg-tabla">
                <table>
                  <thead><tr><th>Alerta</th><th>Cuándo</th><th className="der">En Home</th></tr></thead>
                  <tbody>
                    {datos.alertas.map((a) => (
                      <tr key={a.clave}><td className="font-semibold">{a.nombre}</td><td>{a.descripcion}</td>
                        <td className="der"><Interruptor etiqueta={`Activar ${a.nombre}`} activo={a.activa} disabled={!editable || alertas.pendiente} onChange={(v) => alertas.ejecutar(() => activarAlertaAction(a.clave, v))} /></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Tarjeta>
          ) : null}
          {seccion === "cuenta" ? <CuentaGastos datos={datos.agencia} editable={editable} /> : null}
          {seccion === "roles" ? <Roles roles={datos.roles} editable={editable && user?.tipoUsuario === "ADMIN"} /> : null}
        </div>
      </div>
    </div>
  );
}

function CuentaGastos({ datos, editable }: { datos: DatosConfiguracion["agencia"]; editable: boolean }) {
  const { pendiente, ejecutar } = useAccion();
  const inicial = { ...datos, rfc: datos.rfc ?? "", agenteAduanal: datos.agenteAduanal ?? "", patente: datos.patente ?? "", honorariosBase: String(datos.honorariosBase), ivaHonorarios: String(datos.ivaHonorarios) };
  const [form, setForm] = useState(inicial);
  const cambio = JSON.stringify(form) !== JSON.stringify(inicial);
  return (
    <Tarjeta titulo="Honorarios e IVA" texto="Los honorarios se sugieren al armar la cuenta y el IVA se aplica sobre ellos. Los pagos a terceros y los impuestos de la proforma se suman solos.">
      <div className="clp-cfg-form">
        <div className="clp-rf"><label htmlFor="cg-hon">Honorarios base (MXN)</label><input id="cg-hon" className="clp-rc-input tabular-nums" inputMode="decimal" disabled={!editable} value={form.honorariosBase} onChange={(e) => setForm({ ...form, honorariosBase: e.target.value })} /></div>
        <div className="clp-rf"><label htmlFor="cg-iva">IVA sobre honorarios <span className="clp-rf-opc">0.16 = 16%</span></label><input id="cg-iva" className="clp-rc-input tabular-nums" inputMode="decimal" disabled={!editable} value={form.ivaHonorarios} onChange={(e) => setForm({ ...form, ivaHonorarios: e.target.value })} /></div>
      </div>
      {editable ? (
        <div className="clp-cfg-acc">
          <button type="button" className="clp-btn clp-btn-primary" disabled={pendiente || !cambio} onClick={() => ejecutar(() => guardarAgenciaAction(form))}>
            {pendiente ? <span className="clp-rd-spin clp-rd-spin-blanco" aria-hidden /> : <Check className="h-4 w-4" />}Guardar
          </button>
        </div>
      ) : null}
      <div className="clp-cfg-conceptos">
        <div className="clp-perm-gt">Cómo se arma la cuenta</div>
        <ul>
          <li><b>Pagos hechos por cuenta del cliente</b><span>Pagos a terceros y contribuciones del pedimento.</span></li>
          <li><b>Servicios de la agencia</b><span>Honorarios del agente aduanal más su IVA.</span></li>
        </ul>
      </div>
    </Tarjeta>
  );
}
