-- CreateTable
CREATE TABLE "GastoTercero" (
    "id" TEXT NOT NULL,
    "traficoId" TEXT NOT NULL,
    "proveedorId" INTEGER NOT NULL,
    "pasoId" TEXT NOT NULL,
    "monto" DECIMAL(14,2) NOT NULL,
    "fecha" DATE NOT NULL,
    "nota" TEXT,
    "facturaUrl" TEXT,
    "facturaNombre" TEXT,
    "facturaTamano" INTEGER,
    "traficoPasoId" TEXT,
    "registradoPorId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GastoTercero_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GastoTercero_traficoPasoId_key" ON "GastoTercero"("traficoPasoId");

-- CreateIndex
CREATE INDEX "GastoTercero_traficoId_idx" ON "GastoTercero"("traficoId");

-- CreateIndex
CREATE INDEX "GastoTercero_proveedorId_idx" ON "GastoTercero"("proveedorId");

-- AddForeignKey
ALTER TABLE "GastoTercero" ADD CONSTRAINT "GastoTercero_traficoId_fkey" FOREIGN KEY ("traficoId") REFERENCES "Trafico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastoTercero" ADD CONSTRAINT "GastoTercero_proveedorId_fkey" FOREIGN KEY ("proveedorId") REFERENCES "Proveedores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastoTercero" ADD CONSTRAINT "GastoTercero_pasoId_fkey" FOREIGN KEY ("pasoId") REFERENCES "Paso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastoTercero" ADD CONSTRAINT "GastoTercero_traficoPasoId_fkey" FOREIGN KEY ("traficoPasoId") REFERENCES "TraficoPaso"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GastoTercero" ADD CONSTRAINT "GastoTercero_registradoPorId_fkey" FOREIGN KEY ("registradoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Los proveedores ya asignados a un paso con costo pasan a ser gastos ligados a ese paso.
INSERT INTO "GastoTercero" ("id", "traficoId", "proveedorId", "pasoId", "monto", "fecha", "traficoPasoId", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, tp."traficoId", tp."proveedorId", tp."pasoId", tp."costo", tp."updatedAt"::date, tp."id", tp."updatedAt", tp."updatedAt"
FROM "TraficoPaso" tp
WHERE tp."proveedorId" IS NOT NULL AND tp."costo" IS NOT NULL;
