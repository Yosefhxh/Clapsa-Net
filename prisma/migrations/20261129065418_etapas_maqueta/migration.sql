-- AlterTable
ALTER TABLE "Trafico" ADD COLUMN     "etapaActual" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "etapasDatos" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "etapasEstado" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "etapasFin" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "etapasInicio" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "ArchivoEtapa" (
    "id" TEXT NOT NULL,
    "traficoId" TEXT NOT NULL,
    "etapa" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "tamano" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "subidoPorId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivoEtapa_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ArchivoEtapa_traficoId_etapa_idx" ON "ArchivoEtapa"("traficoId", "etapa");

-- AddForeignKey
ALTER TABLE "ArchivoEtapa" ADD CONSTRAINT "ArchivoEtapa_traficoId_fkey" FOREIGN KEY ("traficoId") REFERENCES "Trafico"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivoEtapa" ADD CONSTRAINT "ArchivoEtapa_subidoPorId_fkey" FOREIGN KEY ("subidoPorId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Datos: las operaciones existentes pasan al proceso por etapas de la maqueta.
-- Abiertas: en la primera etapa (Apertura de referencia), en proceso desde que se crearon.
UPDATE "Trafico"
SET "etapaActual" = 0,
    "etapasEstado" = jsonb_build_object('apertura', 'prc'),
    "etapasInicio" = jsonb_build_object('apertura', to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
WHERE "cerradaEn" IS NULL;

-- Cerradas: todas sus etapas completadas.
UPDATE "Trafico"
SET "etapaActual" = CASE WHEN "tipoOperacion" = 'IMPO' THEN 7 ELSE 5 END,
    "etapasEstado" = CASE WHEN "tipoOperacion" = 'IMPO'
      THEN '{"apertura":"ok","arribo":"ok","previo":"ok","glosa":"ok","pago":"ok","modulacion":"ok","entrega":"ok","cierre":"ok"}'::jsonb
      ELSE '{"apertura":"ok","captura":"ok","ingreso":"ok","modulacion":"ok","salida":"ok","cierre":"ok"}'::jsonb END
WHERE "cerradaEn" IS NOT NULL;

-- Lo ya capturado en la operación se conserva en sus etapas: ETA en la apertura y el número de pedimento en glosa (o captura).
UPDATE "Trafico" SET "etapasDatos" = jsonb_set("etapasDatos", '{apertura}', jsonb_build_object('eta', to_char("eta", 'YYYY-MM-DD')))
WHERE "eta" IS NOT NULL;
UPDATE "Trafico" SET "etapasDatos" = jsonb_set("etapasDatos", CASE WHEN "tipoOperacion" = 'IMPO' THEN '{glosa}'::text[] ELSE '{captura}'::text[] END,
  jsonb_build_object('ped', regexp_replace("numeroPedimento", '\D', '', 'g')))
WHERE "numeroPedimento" IS NOT NULL;

-- Documentos ya subidos: pasan a la etapa de apertura con su categoría (las fotos, al previo).
INSERT INTO "ArchivoEtapa" ("id", "traficoId", "etapa", "categoria", "nombre", "url", "tamano", "mime", "subidoPorId", "createdAt")
SELECT gen_random_uuid()::text, d."traficoId",
       CASE WHEN d."tipo" = 'FOTOS' AND t."tipoOperacion" = 'IMPO' THEN 'previo' ELSE 'apertura' END,
       CASE d."tipo" WHEN 'FACTURA' THEN 'factura' WHEN 'BL' THEN 'bl' WHEN 'PL' THEN 'pl' WHEN 'FOTOS' THEN 'fotos' ELSE 'otros' END,
       COALESCE(d."nombreArchivo", d."tipo"::text), d."url", 0, 'application/pdf', d."subidoPorId", COALESCE(d."subidoEn", d."createdAt")
FROM "DocumentoOperacion" d JOIN "Trafico" t ON t."id" = d."traficoId"
WHERE d."url" IS NOT NULL;
