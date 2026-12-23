-- ============================================================================
-- Gram Arogya - Clean Demo Reset Script (MySQL 8.0+ / Workbench 8.0 CE)
-- Drops and recreates the gram_arogya database cleanly.
-- After running this script in MySQL Workbench:
--   1. Execute sql/mysql_schema.sql
--   2. Execute sql/seed.sql
--   3. Run: cd backend && npm run seed:users
-- ============================================================================

DROP DATABASE IF EXISTS gram_arogya;

CREATE DATABASE gram_arogya
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE gram_arogya;
