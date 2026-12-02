import type { OpcionCliente } from "../types/vistas";

/** Encargo vigente: marcado y con fecha de vigencia de hoy en adelante (o sin fecha). */
export function encargoVigente(c: Pick<OpcionCliente, "encargoConferido" | "fechaVigenciaEncargo">) {
  if (!c.encargoConferido) return false;
  if (!c.fechaVigenciaEncargo) return true;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return new Date(c.fechaVigenciaEncargo) >= hoy;
}
