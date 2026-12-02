-- Servicios de proveedores como lista fija (igual que la maqueta): dejan de depender del catálogo de pasos.

-- Proveedores: cada servicio guarda su clave (la tarifa se conserva).
ALTER TABLE "ProveedorServicio" ADD COLUMN "servicio" TEXT;
UPDATE "ProveedorServicio" ps
SET "servicio" = CASE p."clave"::text WHEN 'OTRAS' THEN 'OTROS' ELSE p."clave"::text END
FROM "Paso" p WHERE p."id" = ps."pasoId";
DELETE FROM "ProveedorServicio" WHERE "servicio" IS NULL;
ALTER TABLE "ProveedorServicio" ALTER COLUMN "servicio" SET NOT NULL;
ALTER TABLE "ProveedorServicio" DROP CONSTRAINT "ProveedorServicio_pasoId_fkey";
DROP INDEX IF EXISTS "ProveedorServicio_proveedorId_pasoId_key";
DROP INDEX IF EXISTS "ProveedorServicio_pasoId_idx";
ALTER TABLE "ProveedorServicio" DROP COLUMN "pasoId";
CREATE UNIQUE INDEX "ProveedorServicio_proveedorId_servicio_key" ON "ProveedorServicio"("proveedorId", "servicio");
CREATE INDEX "ProveedorServicio_servicio_idx" ON "ProveedorServicio"("servicio");

-- Pagos a terceros: el servicio también es la clave; ya no se ligan a un paso del proceso.
ALTER TABLE "GastoTercero" ADD COLUMN "servicio" TEXT;
UPDATE "GastoTercero" g
SET "servicio" = CASE p."clave"::text WHEN 'OTRAS' THEN 'OTROS' ELSE p."clave"::text END
FROM "Paso" p WHERE p."id" = g."pasoId";
UPDATE "GastoTercero" SET "servicio" = 'OTROS' WHERE "servicio" IS NULL;
ALTER TABLE "GastoTercero" ALTER COLUMN "servicio" SET NOT NULL;
ALTER TABLE "GastoTercero" DROP CONSTRAINT "GastoTercero_pasoId_fkey";
ALTER TABLE "GastoTercero" DROP CONSTRAINT IF EXISTS "GastoTercero_traficoPasoId_fkey";
DROP INDEX IF EXISTS "GastoTercero_traficoPasoId_key";
ALTER TABLE "GastoTercero" DROP COLUMN "pasoId";
ALTER TABLE "GastoTercero" DROP COLUMN "traficoPasoId";
