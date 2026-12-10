-- La tabla WidgetUsuario y estas columnas no tienen uso en el sistema:
--   Trafico: etd, blGuia, naviera, puertoOrigen, incoterm, valorFactura, monedaFactura, vendedorExtranjero, fracciones
--   Contenedor: naviera
-- Si alguna contuviera datos, la migración se detiene para no perderlos.
-- monedaFactura siempre vale 'USD' por omisión; solo se detiene si alguna operación tiene otra moneda.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "WidgetUsuario") THEN
    RAISE EXCEPTION 'La tabla WidgetUsuario contiene registros; revísalos antes de eliminarla';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Trafico"
    WHERE "etd" IS NOT NULL OR "blGuia" IS NOT NULL OR "naviera" IS NOT NULL OR "puertoOrigen" IS NOT NULL
       OR "incoterm" IS NOT NULL OR "valorFactura" IS NOT NULL OR "monedaFactura" <> 'USD'
       OR "vendedorExtranjero" IS NOT NULL OR "fracciones" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Trafico tiene datos en columnas que se van a eliminar; revísalos antes de continuar';
  END IF;
  IF EXISTS (SELECT 1 FROM "Contenedor" WHERE "naviera" IS NOT NULL) THEN
    RAISE EXCEPTION 'Contenedor tiene datos en la columna naviera; revísalos antes de continuar';
  END IF;
END $$;

-- DropForeignKey
ALTER TABLE "WidgetUsuario" DROP CONSTRAINT "WidgetUsuario_usuarioId_fkey";

-- AlterTable
ALTER TABLE "Contenedor" DROP COLUMN "naviera";

-- AlterTable
ALTER TABLE "Trafico" DROP COLUMN "blGuia",
DROP COLUMN "etd",
DROP COLUMN "fracciones",
DROP COLUMN "incoterm",
DROP COLUMN "monedaFactura",
DROP COLUMN "naviera",
DROP COLUMN "puertoOrigen",
DROP COLUMN "valorFactura",
DROP COLUMN "vendedorExtranjero";

-- DropTable
DROP TABLE "WidgetUsuario";
