import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  LIMITE_PAGINA_MAXIMO,
  type CaixaNotificacoes,
  type ClienteContrato,
  type Notificacao,
  type NotificacaoId,
} from "@mind/contrato";

import { Button } from "@/componentes/ui/button";

const motivoDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro);

const conciliar = (
  atuais: readonly Notificacao[],
  recebidas: readonly Notificacao[],
) => {
  const itens = new Map(atuais.map((item) => [item.id, item]));
  for (const recebida of recebidas) {
    const atual = itens.get(recebida.id);
    itens.set(
      recebida.id,
      atual === undefined
        ? recebida
        : {
            ...recebida,
            lidaEm: atual.lidaEm === null ? recebida.lidaEm : atual.lidaEm,
            acaoRapida: atual.acaoRapida === null ? null : recebida.acaoRapida,
          },
    );
  }
  return [...itens.values()].sort((a, b) =>
    b.criadaEm.localeCompare(a.criadaEm),
  );
};

type ConexaoAvisos =
  | { readonly estado: "ligada" }
  | {
      readonly estado: "caiu";
      readonly motivo: string;
      readonly religar: () => void;
    };

/**
 * A projeção começa pela primeira página da caixa, a maior que o contrato
 * aceita; o tempo real acrescenta o que chega depois.
 */
export const primeiraPaginaAvisos = {
  limite: LIMITE_PAGINA_MAXIMO,
  cursor: null,
} as const;

export type OperacaoAviso =
  | { readonly tipo: "marcarLida" | "acaoRapida"; readonly id: NotificacaoId }
  | { readonly tipo: "marcarTodas" };

const chaveOperacao = (operacao: OperacaoAviso) =>
  operacao.tipo === "marcarTodas"
    ? operacao.tipo
    : JSON.stringify([operacao.tipo, operacao.id]);

/** A projeção dos avisos da sessão: a caixa, a escuta e as ações em curso. */
export function useProjecao(cliente: ClienteContrato) {
  const [projecao, setProjecao] = useState<{
    itens: readonly Notificacao[];
    cursor: NotificacaoId | null | undefined;
    estado: "lendo" | "lida" | "falhou";
    falha: string | null;
  }>({ itens: [], cursor: undefined, estado: "lendo", falha: null });
  const [tentativa, setTentativa] = useState(0);
  const [tentativaConexao, setTentativaConexao] = useState(0);
  const [falhaConexao, setFalhaConexao] = useState<string | null>(null);
  const [falhasAcoes, setFalhasAcoes] = useState<
    readonly { id: number; mensagem: string }[]
  >([]);
  const proximaFalha = useRef(0);
  const cursorAtual = useRef<NotificacaoId | null | undefined>(undefined);
  const pendentesAtuais = useRef(new Set<string>());
  const [pendentes, setPendentes] = useState<ReadonlySet<string>>(new Set());

  const iniciarOperacao = (operacao: OperacaoAviso) => {
    const chave = chaveOperacao(operacao);
    if (pendentesAtuais.current.has(chave)) return false;
    pendentesAtuais.current.add(chave);
    setPendentes(new Set(pendentesAtuais.current));
    return true;
  };
  const finalizarOperacao = (operacao: OperacaoAviso) => {
    pendentesAtuais.current.delete(chaveOperacao(operacao));
    setPendentes(new Set(pendentesAtuais.current));
  };
  const estaPendente = (operacao: OperacaoAviso) =>
    pendentes.has(chaveOperacao(operacao));

  const receber = useCallback((notificacao: Notificacao) => {
    setProjecao((atual) => ({
      ...atual,
      itens: conciliar(atual.itens, [notificacao]),
    }));
  }, []);

  const receberCaixa = useCallback((caixa: CaixaNotificacoes) => {
    setProjecao((atual) => ({
      itens: conciliar(atual.itens, caixa.itens),
      cursor: atual.cursor === undefined ? caixa.cursor : atual.cursor,
      estado: "lida",
      falha: null,
    }));
  }, []);

  useEffect(() => {
    let ativo = true;
    cliente.notificacoes.caixa(primeiraPaginaAvisos).then(
      (caixa) => {
        if (ativo) receberCaixa(caixa);
      },
      (erro: unknown) => {
        if (ativo)
          setProjecao((atual) => ({
            ...atual,
            estado: "falhou",
            falha: motivoDe(erro),
          }));
      },
    );
    return () => {
      ativo = false;
    };
  }, [cliente, tentativa, receberCaixa]);

  const pronta = projecao.cursor !== undefined;
  if (pronta && cursorAtual.current === undefined)
    cursorAtual.current = projecao.cursor;

  useEffect(() => {
    if (!pronta) return;
    const controle = new AbortController();
    const escutar = async () => {
      const cursor = cursorAtual.current;
      if (cursor === undefined) return;
      const fluxo = await cliente.notificacoes.acompanhar(
        { cursor },
        { signal: controle.signal },
      );
      for await (const notificacao of fluxo) {
        receber(notificacao);
        cursorAtual.current = notificacao.id;
      }
    };
    escutar().then(
      () => {
        if (!controle.signal.aborted)
          setFalhaConexao("A conexão de avisos foi encerrada.");
      },
      (erro: unknown) => {
        if (!controle.signal.aborted) setFalhaConexao(motivoDe(erro));
      },
    );
    return () => controle.abort();
  }, [cliente, tentativaConexao, pronta, receber]);

  const tentarNovamente = () => {
    setProjecao((atual) => ({ ...atual, estado: "lendo", falha: null }));
    setTentativa((atual) => atual + 1);
  };
  const religar = () => {
    setFalhaConexao(null);
    setTentativaConexao((atual) => atual + 1);
  };
  const conexao: ConexaoAvisos =
    falhaConexao === null
      ? { estado: "ligada" }
      : { estado: "caiu", motivo: falhaConexao, religar };

  const registrarFalhaAcao = (mensagem: string) => {
    const id = proximaFalha.current++;
    setFalhasAcoes((atuais) => [...atuais, { id, mensagem }]);
  };
  const dispensarFalhaAcao = (id: number) =>
    setFalhasAcoes((atuais) => atuais.filter((falha) => falha.id !== id));

  return {
    projecao,
    conexao,
    receber,
    receberCaixa,
    tentarNovamente,
    falhasAcoes,
    registrarFalhaAcao,
    dispensarFalhaAcao,
    iniciarOperacao,
    finalizarOperacao,
    estaPendente,
  };
}

export type ProjecaoNotificacoes = ReturnType<typeof useProjecao>;

/**
 * A projeção da estrutura do aluno, para as telas que vêm pelo roteador e
 * não a recebem por props. Fora da estrutura não há projeção (`null`), e a
 * tela mostra isso como falha.
 */
const ContextoNotificacoes = createContext<ProjecaoNotificacoes | null>(null);

/**
 * Publica a projeção que a estrutura criou e mostra as falhas das ações.
 * Quem está dentro da estrutura recebe a projeção por props.
 */
export function ProvedorNotificacoes({
  valor,
  children,
}: {
  valor: ProjecaoNotificacoes;
  children: ReactNode;
}) {
  return (
    <ContextoNotificacoes value={valor}>
      {valor.falhasAcoes.map((falha) => (
        <div
          key={falha.id}
          role="alert"
          className="flex items-center gap-3 bg-amarelo p-4"
        >
          <p>{falha.mensagem}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => valor.dispensarFalhaAcao(falha.id)}
          >
            Dispensar
          </Button>
        </div>
      ))}
      {children}
    </ContextoNotificacoes>
  );
}

/** A projeção publicada pela estrutura, ou `null` fora dela. */
export function useProjecaoNotificacoes(): ProjecaoNotificacoes | null {
  return useContext(ContextoNotificacoes);
}
