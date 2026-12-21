import type {
  AtorServico,
  CategoriaDadoPessoal,
  OrigemAuditoria,
  RegistroAuditoriaPlataforma,
  TipoPedidoTitular,
} from "@mind/contrato";

/**
 * As palavras da tela Segurança e LGPD. O sistema registra identificadores
 * técnicos; aqui eles viram frases que uma pessoa entende. O identificador
 * continua visível, pequeno, para quem precisa investigar.
 */

export const tipoDoPedido: Readonly<
  Record<
    TipoPedidoTitular,
    {
      readonly nome: string;
      readonly pedido: string;
      readonly confirmacao: string;
    }
  >
> = {
  copia: {
    nome: "Cópia dos dados",
    pedido: "A pessoa pediu uma cópia de todos os dados que guardamos dela.",
    confirmacao:
      "Confirme que a cópia dos dados já foi entregue à pessoa. O pedido sai da fila e ela vê, na própria tela de privacidade, que foi atendido.",
  },
  correcao: {
    nome: "Correção",
    pedido: "A pessoa pediu para corrigir um dado pessoal que está errado.",
    confirmacao:
      "Confirme que o dado já foi corrigido. O pedido sai da fila e a pessoa vê que foi atendido.",
  },
  exclusao: {
    nome: "Exclusão da conta",
    pedido:
      "A pessoa pediu para apagar a conta e os dados pessoais dela em todas as empresas.",
    confirmacao:
      "A conta será removida de todas as empresas e os dados pessoais serão apagados. O pedido vira um recibo anônimo. Não dá para desfazer.",
  },
  explicacao: {
    nome: "Explicação",
    pedido:
      "A pessoa pediu para entender como e por que os dados dela são usados.",
    confirmacao:
      "Confirme que a explicação já foi enviada à pessoa. O pedido sai da fila e ela vê que foi atendido.",
  },
};

export const nomeDaCategoria: Readonly<Record<CategoriaDadoPessoal, string>> = {
  nome: "Nome",
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Telefone",
  endereco: "Endereço",
  chaves_segredos: "Chaves e segredos",
  relato_saude: "Relato de saúde",
};

const nomeDoServico: Readonly<Record<AtorServico, string>> = {
  progresso: "progresso",
  recomendacao: "recomendações",
  notificacoes: "notificações",
  tutor: "tutor",
};

/** Quem ou o quê gerou o registro, a partir da origem. */
export const quemRegistrou = (
  origem: OrigemAuditoria,
  servico: AtorServico | null,
): string => {
  switch (origem) {
    case "rota_privacidade":
      return "Uma conta, numa tela de privacidade";
    case "composicao_privacidade":
      return "Uma etapa interna da privacidade";
    case "evento_dominio":
      return "Uma conta, em outra área do produto";
    case "evento_chave_api":
      return "Uma integração, com chave de API";
    case "servico":
      return servico === null
        ? "Um serviço interno"
        : `O serviço interno de ${nomeDoServico[servico]}`;
  }
};

/**
 * O que cada identificador de recurso protege, em palavras. Um recurso que
 * ainda não está aqui aparece pelo próprio identificador, sem esconder nada.
 */
const oQueEhORecurso: ReadonlyMap<string, string> = new Map(
  Object.entries({
    "privacidade.lerAuditoria": "a trilha de auditoria",
    "privacidade.listarPedidosTitular": "a fila de pedidos de titulares",
    "privacidade.atenderPedidoTitular": "o atendimento de um pedido de titular",
    "privacidade.contagensMascaramento": "as contagens de dados mascarados",
    "privacidade.minhaPrivacidade": "as próprias escolhas de privacidade",
    "privacidade.meusPedidos": "os próprios pedidos de privacidade",
    "privacidade.verificarPedidoExclusao":
      "a verificação de um pedido de exclusão",
    "identidade.membrosDaEmpresa": "a lista de pessoas da empresa",
    "identidade.vinculoPorFato": "o vínculo de uma pessoa com a empresa",
    "empresas.pacoteVigentePorFato": "o pacote contratado pela empresa",
    "configuracao.atribuicoesRecomendacao": "as atribuições de conteúdo",
    "configuracao.minhaConfiguracao": "a configuração da própria conta",
    "progresso.doAluno": "o progresso individual de um aluno",
    "bemEstar.agregados": "os números de bem-estar da empresa",
    "bemEstar.minhaEvolucao": "a própria evolução de bem-estar",
    "bemEstar.responderCheckin": "o check-in de bem-estar",
    "recomendacao.inicioDoAluno": "as recomendações de início de um aluno",
    "recomendacao.ordemCatalogoDoAluno": "a ordem do catálogo de um aluno",
    "recomendacao.proveniencia": "o motivo de uma recomendação",
    "recomendacao.cargosAdministrativos": "os cargos administrativos",
    "integracoes.entregas": "as entregas de uma integração",
    "integracoes.destinos.rotacionarSegredo":
      "a troca do segredo de uma integração",
    "integracoes.destinos.remover": "a remoção de uma integração",
    "integracoes.destinos.alterarEventos": "os eventos de uma integração",
  }),
);

const descricaoDoRecurso = (recurso: string) => {
  const conhecido = oQueEhORecurso.get(recurso);
  return conhecido === undefined ? `o recurso ${recurso}` : conhecido;
};

/** Junta a preposição ao artigo do recurso: "de a fila" vira "da fila". */
const contracoes: Readonly<
  Record<"de" | "a", Readonly<Record<"o" | "a" | "os" | "as", string>>>
> = {
  de: { o: "do", a: "da", os: "dos", as: "das" },
  a: { o: "ao", a: "à", os: "aos", as: "às" },
};
const comPreposicao = (preposicao: "de" | "a", texto: string) => {
  const [artigo, ...resto] = texto.split(" ");
  if (artigo === "o" || artigo === "a" || artigo === "os" || artigo === "as")
    return `${contracoes[preposicao][artigo]} ${resto.join(" ")}`;
  return `${preposicao} ${texto}`;
};

export type TomDoRegistro = "leitura" | "negado" | "falha";

/** A frase principal de um registro de auditoria e o tom da marca. */
export const fraseDoRegistro = (
  registro: Pick<RegistroAuditoriaPlataforma, "acao" | "recurso">,
): { readonly frase: string; readonly tom: TomDoRegistro } => {
  switch (registro.acao) {
    case "leitura_sensivel":
      return {
        frase: `Leitura ${comPreposicao("de", descricaoDoRecurso(registro.recurso))}`,
        tom: "leitura",
      };
    case "acesso_negado":
      return {
        frase: `Acesso negado ${comPreposicao("a", descricaoDoRecurso(registro.recurso))}`,
        tom: "negado",
      };
    case "falha_remocao":
      return {
        frase:
          registro.recurso === "privacidade.remocao.prazo"
            ? "A remoção de uma conta passou do prazo sem confirmação"
            : "A remoção de uma conta falhou e não foi confirmada",
        tom: "falha",
      };
  }
};

export const nomeDaAcao: Readonly<
  Record<RegistroAuditoriaPlataforma["acao"], string>
> = {
  leitura_sensivel: "Leitura sensível",
  acesso_negado: "Acesso negado",
  falha_remocao: "Falha de remoção",
};
