-- Drizzle gera ENABLE; FORCE mantém o proprietário sujeito ao isolamento.
ALTER TABLE "identidade_nome_certificado" FORCE ROW LEVEL SECURITY;
