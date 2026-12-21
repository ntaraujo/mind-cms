import {
  eventoEncerrado,
  eventoNoPacote,
  type ClienteContrato,
  type ContextoAutenticado,
  type LerProximoEventoTitular,
} from "@mind/contrato";

export const criarProximoEventoTitular =
  (
    contexto: ContextoAutenticado,
    eventos: Pick<ClienteContrato["eventosAoVivo"], "agenda" | "detalhe">,
    empresas: Pick<ClienteContrato["empresas"], "configuracao">,
  ): LerProximoEventoTitular =>
  async (signal) => {
    if (!contexto.papeis.includes("aluno")) {
      throw new Error("A leitura da agenda titular exige papel aluno");
    }
    const agora = Date.now();
    const [agenda, configuracao] = await Promise.all([
      eventos.agenda({}, { signal }),
      empresas.configuracao(undefined, { signal }),
    ]);
    const candidatos = agenda
      .filter((evento) => !eventoEncerrado(evento, agora))
      .sort(
        (a, b) =>
          Date.parse(a.inicio) - Date.parse(b.inicio) ||
          a.id.localeCompare(b.id),
      );
    for (const evento of candidatos) {
      const detalhe = await eventos.detalhe(
        { eventoId: evento.id },
        { signal },
      );
      if (eventoNoPacote(configuracao.pacote, detalhe, detalhe.sessoes)) {
        return {
          evento,
          origem: {
            camada: "padrao",
            definidaPor: "primeiro evento elegível da agenda",
            textoVisivel: null,
          },
        };
      }
    }
    return null;
  };
