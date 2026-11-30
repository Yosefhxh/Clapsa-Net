-- Los documentos ya son los de cada etapa del proceso (ArchivoEtapa). Se quitan la configuración de
-- documentos anterior y los documentos por operación del modelo anterior (solo quedaban registros vacíos, sin archivo).
DROP TABLE IF EXISTS "DocumentoOperacion";
DROP TABLE IF EXISTS "Documento";
DROP TABLE IF EXISTS "DocumentoConfig";
DROP TYPE IF EXISTS "EstadoDocumento";
DROP TYPE IF EXISTS "TipoDocumento";
DROP TYPE IF EXISTS "RequisitoDocumento";
