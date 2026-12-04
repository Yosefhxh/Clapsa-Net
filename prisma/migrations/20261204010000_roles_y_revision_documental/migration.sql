-- Roles: Editor pasa a Operador, Consulta conserva su nombre en español y se agrega Cumplimiento.
ALTER TYPE "TipoUsuario" RENAME VALUE 'EDITOR' TO 'OPERADOR';
ALTER TYPE "TipoUsuario" RENAME VALUE 'VIEWER' TO 'CONSULTA';
ALTER TYPE "TipoUsuario" ADD VALUE 'CUMPLIMIENTO' AFTER 'OPERADOR';
ALTER TABLE "Usuario" ALTER COLUMN "tipoUsuario" SET DEFAULT 'CONSULTA';

-- Revisión documental de Cumplimiento.
CREATE TYPE "EstadoRevision" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');
ALTER TABLE "ArchivoEtapa"
  ADD COLUMN "revision" "EstadoRevision" NOT NULL DEFAULT 'PENDIENTE',
  ADD COLUMN "revisadoPorId" INTEGER,
  ADD COLUMN "revisadoEn" TIMESTAMP(3),
  ADD COLUMN "motivoRevision" TEXT;
ALTER TABLE "ArchivoEtapa" ADD CONSTRAINT "ArchivoEtapa_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Los documentos que ya existían se dan por aprobados para no detener operaciones en curso.
UPDATE "ArchivoEtapa" SET "revision" = 'APROBADO', "revisadoEn" = "createdAt";

-- Bitácora: campo modificado.
ALTER TABLE "EventoOperacion" ADD COLUMN "campo" TEXT;

-- Régimen fiscal tomado de la Constancia de Situación Fiscal.
ALTER TABLE "Cliente" ADD COLUMN "regimenFiscal" TEXT;
ALTER TABLE "Proveedores" ADD COLUMN "regimenFiscal" TEXT;
