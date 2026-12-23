-- =============================================================================
-- RosterSport — Bootstrap de Base de Datos en PostgreSQL 19 (Windows / Local)
-- =============================================================================
-- Crea una base de datos independiente llamada `torneos_deportivos`
-- reutilizando el servidor PostgreSQL 19 existente (localhost:5432, usuario "Hache")
-- SIN tocar ni mezclar con `examenes_escolares` ni otras bases de datos.
--
-- Ejecución recomendada en PowerShell (pedirá la contraseña de forma interactiva):
--   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h localhost -p 5432 -U Hache -d postgres -f .\apps\api\scripts\bootstrap.sql
-- =============================================================================

SELECT 'Verificando rol "Hache" y creando base de datos torneos_deportivos...' AS info;

-- Nota: CREATE DATABASE no puede ejecutarse dentro de un bloque DO/transacción.
-- Si la base de datos ya existe, psql mostrará un aviso sin destruir datos existentes.
CREATE DATABASE torneos_deportivos
  WITH OWNER = "Hache"
       ENCODING = 'UTF8'
       TEMPLATE = template0;

\connect torneos_deportivos

-- Extensiones útiles para búsquedas sin acentos y UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "unaccent";

GRANT ALL PRIVILEGES ON DATABASE torneos_deportivos TO "Hache";
GRANT ALL ON SCHEMA public TO "Hache";

SELECT 'Base de datos torneos_deportivos lista para migraciones Prisma.' AS status;
