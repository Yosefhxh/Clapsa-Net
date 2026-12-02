-- Folios de operación: el prefijo CLPT cambia a IMP (importación) o EXP (exportación).
-- Se conserva el número, así que no hay folios repetidos y las referencias siguen siendo las mismas.
UPDATE "Trafico"
SET "referenciaAutomatica" = (CASE WHEN "tipoOperacion" = 'EXPO' THEN 'EXP' ELSE 'IMP' END) || SUBSTRING("referenciaAutomatica" FROM 5)
WHERE "referenciaAutomatica" LIKE 'CLPT-%';

-- IMP y EXP comparten un solo consecutivo, que continúa donde iba el de CLPT.
UPDATE "Consecutivo" SET "prefijo" = 'OPERACION' WHERE "prefijo" = 'CLPT';
