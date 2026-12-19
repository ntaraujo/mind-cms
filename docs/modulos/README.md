# Módulos

Cada arquivo descreve um módulo com a mesma estrutura:

- **Responsabilidade** e **não faz** (fronteira explícita).
- **Dados que é dono**: só ele escreve e lê essas tabelas.
- **Publica** e **consome**: eventos do catálogo no pacote `contrato`.
- **Contrato**: principais rotas que expõe.
- **Telas** que dependem dele.
- **Detalhes e decisões**.

Regra: um módulo não importa outro. Precisa de algo de outro módulo? Ou consome um evento dele, ou chama a rota pública dele pelo contrato. Se nenhum dos dois resolve, a fronteira está errada: pare e leve ao coordenador.

Base que todos recebem pelo tipo (não publicam eventos de negócio): Identidade, Empresas, Configuração, Privacidade, Mídia.
