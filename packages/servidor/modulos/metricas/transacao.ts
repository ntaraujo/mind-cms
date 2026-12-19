import type { EffectPgDatabase } from "drizzle-orm/effect-postgres";

// Tipo da transação fornecida pelo serviço de banco, não uma conexão paralela.
export type TransacaoMetricas = Parameters<
  Parameters<EffectPgDatabase["transaction"]>[0]
>[0];
