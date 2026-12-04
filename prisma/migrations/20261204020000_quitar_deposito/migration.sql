-- La tabla Deposito no tiene uso en el sistema.
-- Si contuviera registros, la migración se detiene para no perderlos.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Deposito") THEN
    RAISE EXCEPTION 'La tabla Deposito contiene registros; revísalos antes de eliminarla';
  END IF;
END $$;

-- DropTable
DROP TABLE "Deposito";
