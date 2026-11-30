import type { Semaforo as ValorSemaforo, TipoCliente } from "@prisma/client";
import { Pill, type TonoPill } from "@/shared/components/ui/Pill";

const TONO_SITUACION: Record<string, TonoPill> = {
  "En espera de cliente": "info",
  "En reconocimiento": "riesgo",
  "Por pagar pedimento": "alerta",
  Desaduanada: "ok",
  Despachada: "ok",
  Cerrada: "neutro",
};

export function PillSituacion({ situacion }: { situacion: string }) {
  return <Pill tono={TONO_SITUACION[situacion] ?? "info"}>{situacion}</Pill>;
}

export function Semaforo({ valor }: { valor: ValorSemaforo | null }) {
  if (valor === "ROJO") return <Pill tono="riesgo">Rojo</Pill>;
  if (valor === "VERDE") return <Pill tono="ok">Verde</Pill>;
  return <Pill tono="neutro">Pendiente</Pill>;
}

export function TipoClienteBadge({ tipo }: { tipo: TipoCliente }) {
  return <span className={`clp-tipo-cli clp-tipo-cli-${tipo.toLowerCase()}`}>{tipo === "DIRECTO" ? "Directo" : "Forwarder"}</span>;
}

export function TipoOperacionTag({ tipo }: { tipo: "IMPO" | "EXPO" }) {
  return <span className={`clp-chip ${tipo === "EXPO" ? "!bg-[#f0ebfb] !text-[#5b3aa8]" : ""}`}>{tipo}</span>;
}

export function BarraAvance({ completados, total }: { completados: number; total: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="clp-progreso !h-1.5 w-20"><i className="block h-full rounded-full bg-aduanaBlue" style={{ width: `${total ? (completados / total) * 100 : 0}%` }} /></span>
      <span className="text-xs text-texto-tenue tabular-nums">{completados}/{total}</span>
    </span>
  );
}
