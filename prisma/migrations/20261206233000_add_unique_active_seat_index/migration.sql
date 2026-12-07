-- Impede condição de corrida (overbooking no mesmo assento) em nível de banco de dados
-- para reservas ativas ou em andamento no mesmo espaço (comparação case-insensitive e sem espaços extras).
CREATE UNIQUE INDEX IF NOT EXISTS "idx_reservas_assento_ativo_unico"
ON "reservas" ("espacoId", LOWER(TRIM("identificadorAssento")))
WHERE "status" IN ('ATIVA', 'EM_ANDAMENTO');
