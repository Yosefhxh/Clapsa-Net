"use client";

import { SALIDA_LISTA_MS, salirRegistro } from "@/shared/utils/viajeRegistro";
import { usePantalla, usePorPagina } from "@/shared/hooks/usePantalla";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Power, UserRound, UserX } from "lucide-react";
import { Download, LayoutGrid, Lock, Pencil, ShieldCheck, Trash2 } from "@/shared/components/ui/iconos";
import { VacioInicio } from "@/shared/components/ui/EstadoVacio";
import { useSession } from "@/features/session";
import { Avatar } from "@/shared/components/ui/Avatar";
import { useConfirmar } from "@/shared/components/ui/Confirmar";
import { useEliminar } from "@/shared/components/ui/ConfirmarEliminar";
import { DataTable, descargarCsv, type Columna, type FiltroRapido } from "@/shared/components/ui/DataTable";
import { Kebab, type AccionKebab } from "@/shared/components/ui/Kebab";
import { MorphModal, type DatosMorph } from "@/shared/components/ui/MorphModal";
import { Pill } from "@/shared/components/ui/Pill";
import { useAccion } from "@/shared/hooks/useAccion";
import { esHoy, formatoAcceso, formatoFecha, formatoFechaHora24 } from "@/shared/utils/formato";
import { CeldaDetalle, CeldaIdentidad, FranjaDetalle } from "@/shared/components/ui/FranjaDetalle";
import { CuadriculaFichas, Ficha, FichaCabeza, formatoFicha, FxCheck, FxFila, FxStat } from "@/shared/components/ui/Fichas";
import { cambiarEstadoUsuario, eliminarUsuarioAction } from "../actions/usuarios";
import { permisosDeRol, ROLES, type MatrizPermisos, type UsuarioFila } from "../roles";
import { RegistroUsuario } from "./RegistroUsuario";

export type { UsuarioFila };
import type { MovimientoUsuario } from "../dal/usuarios-dal";

/** Qué puede hacer cada rol, en una frase. */
const FRASE_ROL: Record<UsuarioFila["tipoUsuario"], string> = {
  ADMIN: "Usuarios y configuración; también opera. No aprueba documentos.",
  OPERADOR: "Crea operaciones, sube documentos y registra clientes y proveedores.",
  CUMPLIMIENTO: "Revisa y aprueba o rechaza los documentos del expediente.",
  CONSULTA: "Solo consulta: ve el avance, no modifica.",
};

const activo = (u: UsuarioFila) => u.estado === "ACTIVO";
const PillEstado = ({ u }: { u: UsuarioFila }) => <Pill tono={activo(u) ? "ok" : "neutro"}>{activo(u) ? "Activo" : "Inactivo"}</Pill>;
const PillRol = ({ u }: { u: UsuarioFila }) => <Pill tono={ROLES[u.tipoUsuario].tono}>{ROLES[u.tipoUsuario].nombre}</Pill>;

/** Hace cuánto: «hace 5 min», «hace 3 h», «ayer», «hace 4 días» o la fecha. */
function hace(fecha: string, ahora: string) {
  const ts = new Date(fecha).getTime();
  const m = Math.round((new Date(ahora).getTime() - ts) / 6e4);
  if (m < 1) return "hace un momento";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : d < 30 ? `hace ${d} días` : formatoFecha(fecha);
}


type Modo =
  | { tipo: "lista" }
  | { tipo: "saliendo"; editando: UsuarioFila | null; password: boolean }
  | { tipo: "registro"; editando: UsuarioFila | null; password: boolean; n: number };

export function UsuariosVista({ usuarios, ahora, matriz, actividad = {}, movimientos = {} }: { usuarios: UsuarioFila[]; ahora: string; matriz: MatrizPermisos; actividad?: Record<number, MovimientoUsuario[]>; movimientos?: Record<number, number> }) {
  const porPaginaFichas = usePorPagina(8);
  const pantalla = usePantalla();
  const angosta = pantalla === "tableta" || pantalla === "celular";
  const { user } = useSession();
  const esAdmin = user?.tipoUsuario === "ADMIN";
  const pedirEliminar = useEliminar();
  const yo = user?.id ?? null;
  const confirmar = useConfirmar();
  const { ejecutar } = useAccion();
  const [modo, setModo] = useState<Modo>({ tipo: "lista" });
  const [volviendo, setVolviendo] = useState(false);
  const [resaltar, setResaltar] = useState<number | null>(null);
  const [morph, setMorph] = useState<{ origen: HTMLElement; usuario: UsuarioFila } | null>(null);
  const acceso = (u: UsuarioFila) => formatoAcceso(u.ultimoAcceso, ahora);

  useEffect(() => {
    if (resaltar == null) return;
    const t = setTimeout(() => setResaltar(null), 2900);
    return () => clearTimeout(t);
  }, [resaltar]);

  const abrirRegistro = useCallback((editando: UsuarioFila | null, password = false) => {
    setMorph(null);
    setModo({ tipo: "saliendo", editando, password });
    setTimeout(() => setModo({ tipo: "registro", editando, password, n: 0 }), SALIDA_LISTA_MS);
  }, []);
  const volver = (guardado?: { id: number; otro: boolean }) => {
    if (guardado?.otro) { setModo((m) => ({ tipo: "registro", editando: null, password: false, n: (m.tipo === "registro" ? m.n : 0) + 1 })); return; }
    // Salida como en la maqueta: la barra viaja de regreso a la ficha de origen o a la nueva.
    salirRegistro(() => {
      setModo({ tipo: "lista" });
      setVolviendo(true);
      setTimeout(() => setVolviendo(false), 700);
      if (guardado) setResaltar(guardado.id);
    }, guardado ? "nueva" : "origen");
  };

  const alternarEstado = async (u: UsuarioFila) => {
    const baja = activo(u);
    const ok = await confirmar({
      titulo: `¿${baja ? "Desactivar" : "Reactivar"} a ${u.nombre}?`,
      texto: baja ? "No podrá iniciar sesión y se cerrarán sus sesiones activas. Su historial se conserva." : "Volverá a poder iniciar sesión.",
      ok: baja ? "Desactivar" : "Reactivar",
      peligro: baja,
    });
    if (!ok) return;
    ejecutar(async () => {
      const r = await cambiarEstadoUsuario(u.id, !baja);
      return r.success
        ? { ok: true as const, data: undefined, mensaje: baja ? `${u.nombre} quedó inactivo.` : `${u.nombre} se reactivó.` }
        : { ok: false as const, error: r.error ?? "No se pudo cambiar el estado." };
    }, (bien) => bien && setResaltar(u.id));
  };

  /** Solo el administrador, nunca a sí mismo ni al último administrador activo. */
  const eliminar = (u: UsuarioFila, ancla: HTMLElement | null, antes?: () => void) => {
    const ultimoAdmin = u.tipoUsuario === "ADMIN" && activo(u) && usuarios.filter((x) => x.tipoUsuario === "ADMIN" && activo(x)).length <= 1;
    return pedirEliminar({
      ancla,
      titulo: `¿Eliminar a ${u.nombre}?`,
      texto: "Se borra su cuenta y ya no podrá iniciar sesión. Lo que registró en las operaciones se conserva. No se puede deshacer.",
      bloqueo: ultimoAdmin ? { texto: "Es el único administrador activo: debe quedar al menos uno." } : undefined,
      accion: async () => {
        const r = await eliminarUsuarioAction(u.id);
        return r.success ? { ok: true as const, data: undefined } : { ok: false as const, error: r.error ?? "No se pudo eliminar el usuario." };
      },
      mensaje: `${u.nombre} se eliminó correctamente.`,
      antes,
    });
  };

  const acciones = (u: UsuarioFila): AccionKebab[] => [
    { icono: <Pencil aria-hidden />, texto: "Editar", alElegir: () => abrirRegistro(u) },
    { icono: <Lock aria-hidden />, texto: "Restablecer contraseña", alElegir: () => abrirRegistro(u, true) },
    ...(u.id !== yo ? [{ icono: activo(u) ? <UserX aria-hidden /> : <Power aria-hidden />, texto: activo(u) ? "Desactivar" : "Reactivar", peligro: activo(u), alElegir: () => alternarEstado(u) }] : []),
    ...(esAdmin && u.id !== yo ? [{ icono: <Trash2 aria-hidden />, texto: "Eliminar", peligro: true, separar: true, alElegir: (ancla: HTMLElement | null) => eliminar(u, ancla) }] : []),
  ];

  const botonesDetalle = (u: UsuarioFila, antes?: () => void, pequenos?: boolean) => (
    <>
      {esAdmin && u.id !== yo ? <button type="button" className="clp-btn-eliminar" title="Eliminar usuario" aria-label={`Eliminar a ${u.nombre}`} onClick={(e) => { e.stopPropagation(); eliminar(u, e.currentTarget, antes); }}><Trash2 aria-hidden /></button> : null}
      <button type="button" className={`clp-btn clp-btn-secondary ${pequenos ? "clp-btn-sm" : ""}`} onClick={() => { antes?.(); abrirRegistro(u, true); }}><Lock className="h-4 w-4" />Restablecer Contraseña</button>
      <button type="button" className={`clp-btn clp-btn-primary ${pequenos ? "clp-btn-sm" : ""}`} onClick={() => { antes?.(); abrirRegistro(u); }}><Pencil className="h-4 w-4" />Editar</button>
    </>
  );

  /** Pie de las fichas: eliminar junto a «Editar» (la contraseña se restablece desde Editar). */
  const pieFicha = (u: UsuarioFila, chico: boolean) => (
    <span className="clp-usr-acc">
      {esAdmin && u.id !== yo ? <button type="button" className="clp-btn-eliminar" title="Eliminar" aria-label={`Eliminar a ${u.nombre}`} onClick={(e) => { e.stopPropagation(); eliminar(u, e.currentTarget); }}><Trash2 aria-hidden /></button> : null}
      {activo(u) || u.id === yo
        ? <button type="button" className={`clp-btn clp-btn-primary ${chico ? "clp-btn-sm" : ""}`} onClick={() => abrirRegistro(u)}><Pencil className="h-4 w-4" />Editar</button>
        : <button type="button" className={`clp-btn clp-btn-secondary ${chico ? "clp-btn-sm" : ""} clp-usr-react`} onClick={() => alternarEstado(u)}>Reactivar</button>}
    </span>
  );

  const detalleMorph = (u: UsuarioFila): DatosMorph => ({
    icono: <Avatar texto={u.nombre} className="clp-av-redondo" />,
    eyebrow: `Usuario · ${ROLES[u.tipoUsuario].nombre}${u.id === yo ? " · Tú" : ""}`,
    titulo: u.nombre,
    pills: <PillEstado u={u} />,
    cuerpo: (
      <>
        <div className="clp-mm-col">
          <section>
            <div className="clp-mm-t">Cuenta</div>
            <div className="clp-mm-grid">
              <div className="clp-campo ancho"><small>Correo</small><span className="break-all">{u.correo}</span></div>
              <div className="clp-campo"><small>Rol</small><span><PillRol u={u} /></span></div>
              <div className="clp-campo"><small>Último acceso</small>{acceso(u)}</div>
              <div className="clp-campo"><small>Alta</small>{formatoFecha(u.fechaRegistro)}</div>
            </div>
          </section>
        </div>
        <div className="clp-mm-col">
          <section>
            <div className="clp-mm-t">Qué Puede Hacer</div>
            <ul className="clp-mm-ops">
              {permisosDeRol(u.tipoUsuario, matriz).map((t) => <li key={t}><span>{t}</span><Pill tono="ok">Permitido</Pill></li>)}
            </ul>
          </section>
        </div>
      </>
    ),
    acciones: (cerrar) => botonesDetalle(u, () => cerrar({ inmediato: true })),
  });

  const abrirDetalle = (el: HTMLElement, u: UsuarioFila) => setMorph({ origen: el, usuario: u });


  /** Todos los permisos que existen en algún rol, y los del rol del usuario. */
  const todosPermisos = useMemo(() => [...new Set((Object.keys(ROLES) as UsuarioFila["tipoUsuario"][]).flatMap((r) => permisosDeRol(r, matriz)))], [matriz]);

  /** Un solo usuario: ficha completa con permisos, cuenta y actividad. */
  const fichaCompleta = (u: UsuarioFila) => {
    const mios = permisosDeRol(u.tipoUsuario, matriz);
    const movs = actividad[u.id] ?? [];
    return (
      <Ficha
        key={u.id}
        formato="completa"
        apagada={!activo(u)}
        cabeza={<FichaCabeza avatar={<Avatar texto={u.nombre} className="clp-av-redondo" />} ceja={`Usuario · ${ROLES[u.tipoUsuario].nombre}${u.id === yo ? " · Tú" : ""}`} titulo={u.nombre} pills={<PillEstado u={u} />} />}
        pie={pieFicha(u, false)}
      >
        <div className="clp-fx-stats">
          <FxStat valor={ROLES[u.tipoUsuario].nombre} etiqueta="Rol" />
          <FxStat valor={acceso(u)} etiqueta="Último acceso" />
          <FxStat valor={`${mios.length} de ${todosPermisos.length}`} etiqueta="Permisos" />
          <FxStat valor={movimientos[u.id] ?? 0} etiqueta="Movimientos" />
        </div>
        <div className="clp-fx-cols">
          <div className="clp-fx-col">
            <section className="clp-fx-crece"><div className="clp-mm-t">Permisos</div>
              <div className="clp-fx-box clp-fx-permisos">{todosPermisos.map((t) => { const si = mios.includes(t); return <FxCheck key={t} estado={si ? "ok" : "no"} texto={t} valor={si ? "Permitido" : "Sin acceso"} />; })}</div>
            </section>
          </div>
          <div className="clp-fx-col">
            <section><div className="clp-mm-t">Cuenta</div>
              <div className="clp-fx-box clp-fx-cuenta"><FxFila etiqueta="Correo">{u.correo}</FxFila></div>
            </section>
            <section className="clp-fx-crece"><div className="clp-mm-t">Actividad Reciente</div>
              {movs.length ? (
                <ul className="clp-fx-act">{movs.slice(0, 5).map((m, i) => <li key={i}><small className="clp-mono">{formatoFechaHora24(m.fecha)}</small><span><b>{m.accion}</b> · <span className="clp-mono">{m.folio}</span></span></li>)}</ul>
              ) : <div className="clp-fx-vacio"><b>Sin movimientos</b><small>Aún no registra actividad en las operaciones.</small></div>}
            </section>
          </div>
        </div>
      </Ficha>
    );
  };

  /** De 2 a 4 usuarios: tarjeta limpia con rol, permisos, último acceso y movimientos. */
  const fichaLimpia = (u: UsuarioFila, nMovs: number, conLista: boolean) => {
    const mios = permisosDeRol(u.tipoUsuario, matriz);
    const total = Math.max(todosPermisos.length, mios.length, 1);
    const movs = (actividad[u.id] ?? []).slice(0, nMovs);
    return (
      <article key={u.id} className={`clp-mcard clp-mc-full clp-mc-media clp-mc-usr ${activo(u) ? "" : "apagada"} ${resaltar === u.id ? "nueva" : ""}`}>
        <div className="clp-mm-head clp-mcf-head">
          <Avatar texto={u.nombre} className="clp-av-redondo" />
          <div className="clp-mm-tit"><h3>{u.nombre}{u.id === yo ? <span className="clp-mu-tu">Tú</span> : null}</h3><div className="clp-fx-cab-sub">{u.correo}</div></div>
          <div className="clp-mm-pills"><PillEstado u={u} /></div>
        </div>
        <div className="clp-mm-body clp-mcf-body">
          <div className="clp-usr-cuerpo">
            <section className="clp-usr-rol">
              <span className="clp-usr-pill"><PillRol u={u} /></span>
              <p>{FRASE_ROL[u.tipoUsuario]}</p>
              <div className="clp-usr-barra"><span><i style={{ width: `${(mios.length / total) * 100}%` }} /></span><small><b>{mios.length} de {total}</b> permisos</small></div>
              {conLista ? <div className="clp-usr-lista">{mios.map((t) => <span key={t}><Check aria-hidden />{t}</span>)}</div> : null}
            </section>
            <section className="clp-usr-act">
              <small className="clp-usr-t">Último acceso</small>
              <b className="clp-usr-hora">{acceso(u)}</b>
              {movs.length ? (
                <div className="clp-usr-movs">{movs.map((m, i) => <div key={i} className="clp-usr-mov"><b>{m.accion}</b><small><span className="clp-mono">{m.folio}</span> · {hace(m.fecha, ahora)}</small></div>)}</div>
              ) : <div className="clp-usr-mov clp-usr-sin">Aún no registra actividad</div>}
            </section>
          </div>
        </div>
        <div className="clp-mm-acc clp-mcf-acc clp-usr-pie">
          <button type="button" className="clp-fx-link clp-usr-ver" onClick={(e) => abrirDetalle(e.currentTarget.closest("article")!, u)}>Ver permisos ›</button>
          <span className="sp" />
          {pieFicha(u, true)}
        </div>
      </article>
    );
  };

  const tarjetas = (filas: UsuarioFila[]) => {
    const n = filas.length;
    if (n === 1) return <CuadriculaFichas n={1}>{fichaCompleta(filas[0])}</CuadriculaFichas>;
    if (formatoFicha(n, angosta) !== "chica") return <CuadriculaFichas n={n} className="clp-usr-grid">{filas.map((u) => fichaLimpia(u, n === 4 ? 1 : 3, n === 2))}</CuadriculaFichas>;
    return (
    <CuadriculaFichas n={n} chica>
      {filas.map((u, i) => (
        <article
          key={u.id}
          className={`clp-mcard clp-mu-card ${activo(u) ? "" : "apagada"} ${resaltar === u.id ? "nueva" : ""}`}
          style={{ "--i": i } as React.CSSProperties}
          tabIndex={0}
          role="button"
          aria-haspopup="dialog"
          aria-label={`${u.nombre}, ${ROLES[u.tipoUsuario].nombre}`}
          onClick={(e) => abrirDetalle(e.currentTarget, u)}
          onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); abrirDetalle(e.currentTarget, u); } }}
        >
          <div className="clp-mu-top"><Kebab acciones={acciones(u)} etiqueta={`Acciones de ${u.nombre}`} /></div>
          <div className="clp-mu-av">
            <Avatar texto={u.nombre} className="clp-av-redondo" />
            {activo(u) && esHoy(u.ultimoAcceso, ahora) ? <i className="clp-en-linea" title="Activo Hoy" /> : null}
          </div>
          <h4 className="clp-mc-nom">{u.nombre}{u.id === yo ? <span className="clp-mu-tu">Tú</span> : null}</h4>
          <div className="clp-mu-correo">{u.correo}</div>
          <div className="clp-mu-badges"><PillRol u={u} /><PillEstado u={u} /></div>
          <div className="clp-mu-pie"><b>{acceso(u)}</b><small>Último acceso</small></div>
        </article>
      ))}
    </CuadriculaFichas>
    );
  };

  const columnas = useMemo<Columna<UsuarioFila>[]>(() => [
    { id: "nombre", encabezado: "Nombre", celda: (u) => <span className="font-semibold">{u.nombre}{u.id === yo ? <span className="ml-2 text-xs font-normal text-texto-tenue">(tú)</span> : null}</span>, orden: (u) => u.nombre, csv: (u) => u.nombre },
    { id: "rol", encabezado: "Rol", celda: (u) => <PillRol u={u} />, orden: (u) => u.tipoUsuario, csv: (u) => ROLES[u.tipoUsuario].nombre },
    { id: "estado", encabezado: "Estado", celda: (u) => <PillEstado u={u} />, orden: (u) => u.estado, csv: (u) => (activo(u) ? "Activo" : "Inactivo") },
    { id: "acceso", encabezado: "Último acceso", celda: (u) => <span className="tabular-nums">{formatoAcceso(u.ultimoAcceso, ahora)}</span>, orden: (u) => u.ultimoAcceso ?? "", csv: (u) => formatoAcceso(u.ultimoAcceso, ahora), alinear: "der" },
  ], [yo, ahora]);

  const columnasCsv: Columna<UsuarioFila>[] = [
    ...columnas,
    { id: "correo", encabezado: "Correo", celda: () => null, csv: (u) => u.correo },
    { id: "alta", encabezado: "Alta", celda: () => null, csv: (u) => formatoFecha(u.fechaRegistro) },
  ];

  const filtros = useMemo<FiltroRapido<UsuarioFila>[]>(() => [
    ...(Object.keys(ROLES) as (keyof typeof ROLES)[]).map((r) => ({ id: r, etiqueta: ROLES[r].corto, cumple: (u: UsuarioFila) => u.tipoUsuario === r })),
    { id: "inactivos", etiqueta: "Inactivos", cumple: (u) => !activo(u) },
  ], []);

  const totalPermisos = useMemo(() => new Set((Object.keys(ROLES) as UsuarioFila["tipoUsuario"][]).flatMap((r) => permisosDeRol(r, matriz))).size, [matriz]);
  const expandir = (u: UsuarioFila) => {
    const n = permisosDeRol(u.tipoUsuario, matriz).length;
    const total = Math.max(totalPermisos, n, 1);
    const movs = (actividad[u.id] ?? []).slice(0, 2);
    return (
      <FranjaDetalle>
        <CeldaIdentidad titulo="Usuario" avatar={<Avatar texto={u.nombre} />} nombre={u.nombre} sub={u.correo} extra={<PillRol u={u} />} />
        <CeldaDetalle
          titulo="Rol y Acceso"
          secundario={<span className="clp-dfr-barra"><span><i style={{ width: `${(n / total) * 100}%` }} /></span><small><b>{n} de {total}</b> permisos</small></span>}
        >
          <span className="clp-dfr-et">{FRASE_ROL[u.tipoUsuario]}</span>
        </CeldaDetalle>
        <CeldaDetalle titulo="Acceso" secundario={<PillEstado u={u} />}>
          <div className="clp-dfr-fila"><b>{acceso(u)}</b><span className="clp-dfr-et">último acceso</span></div>
        </CeldaDetalle>
        <CeldaDetalle titulo="Actividad Reciente">
          {movs.length ? movs.map((m, i) => (
            <div key={i} className="clp-dfr-mov"><small className="clp-mono">{formatoFecha(m.fecha)}</small><span><b>{m.accion}</b> · <span className="clp-mono">{m.folio}</span></span></div>
          )) : <span className="clp-dfr-et">Sin movimientos</span>}
        </CeldaDetalle>
        <CeldaDetalle titulo="Acciones">
          <button type="button" className="clp-btn clp-btn-secondary clp-btn-sm" onClick={() => abrirRegistro(u, true)}><Lock className="h-4 w-4" />Restablecer Contraseña</button>
        </CeldaDetalle>
      </FranjaDetalle>
    );
  };

  if (modo.tipo === "registro") {
    return <RegistroUsuario key={`${modo.editando?.id ?? "nuevo"}-${modo.n}`} matriz={matriz} editando={modo.editando} yo={yo} enfocarPassword={modo.password} onVolver={volver} />;
  }

  return (
    <div className={`clp-cli ${modo.tipo === "saliendo" ? "clp-rc-saliendo" : ""} ${volviendo ? "clp-rc-volviendo" : ""}`}>
      <div className="clp-page-head flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="clp-page-title">Gestión de Usuarios</h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="clp-btn clp-btn-secondary" onClick={() => descargarCsv("usuarios", columnasCsv, usuarios)}>
            <Download className="h-4 w-4" /> Exportar
          </button>
          <button type="button" className="clp-btn clp-btn-primary" onClick={() => abrirRegistro(null)}>
            <Plus className="h-4 w-4" /> Nuevo Usuario
          </button>
        </div>
      </div>

      <DataTable
        className="clp-cli-tabla"
        filas={usuarios}
        columnas={columnas}
        vacio={
          <VacioInicio
            icono={<UserRound aria-hidden />}
            titulo="Aún no hay usuarios"
            texto="Crea el primero con «Nuevo usuario», arriba a la derecha."
            pasos={[
              { icono: <UserRound aria-hidden />, titulo: "Registra nombre y correo", texto: "El correo es con el que la persona iniciará sesión." },
              { icono: <ShieldCheck aria-hidden />, titulo: "Elige el rol", texto: "Admin, Editor o Consulta, cada uno con lo que puede hacer." },
              { icono: <Lock aria-hidden />, titulo: "Comparte el acceso", texto: "Envía la contraseña temporal; podrá cambiarla al entrar." },
            ]}
          />
        }
        idFila={(u) => u.id}
        textoBusqueda={(u) => `${u.nombre} ${u.correo}`}
        placeholderBusqueda="Nombre o correo"
        nombreRegistros="usuarios"
        filtros={filtros}
        ordenInicial={{ columna: "nombre", dir: "asc" }}
        recordarComo="usuarios"
        vistaAlterna={{ etiqueta: "Tarjetas", icono: <LayoutGrid aria-hidden />, porPagina: porPaginaFichas, render: tarjetas }}
        flotante
        expandir={expandir}
      />

      {morph ? <MorphModal key={morph.usuario.id} origen={morph.origen} datos={detalleMorph(morph.usuario)} alCerrar={() => setMorph(null)} /> : null}
    </div>
  );
}
