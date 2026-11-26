-- Run once by the db-test service when it starts (docker-entrypoint-initdb.d).
-- Prisma empties the shadow database each time it compares the migrations with the schema
-- (npm run db:check): it must never be a database that holds data.
CREATE DATABASE flowshopper_shadow;
