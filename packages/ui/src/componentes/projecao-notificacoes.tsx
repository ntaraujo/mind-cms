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
import { comPrazo } from "@/lib/prazo";

const motivoDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro);

const conciliar = (atual: Notificacao, recebida: Notificacao) => ({
  ...recebida,
  lidaEm: atual.lidaEm === null ? recebida.lidaEm : atual.lidaEm,
  acaoRapida: atual.acaoRapida === null ? null : recebida.acaoRapida,
});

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
const primeiraPaginaAvisos = {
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
    naoLidas: CaixaNotificacoes["naoLidas"];
    estado: "lendo" | "lida" | "falhou";
    falha: string | null;
  }>({ itens: [], naoLidas: 0, estado: "lendo", falha: null });
  const [tentativa, setTentativa] = useState(0);
  const [tentativaConexao, setTentativaConexao] = useState(0);
  const [falhaConexao, setFalhaConexao] = useState<string | null>(null);
  const [falhasAcoes, setFalhasAcoes] = useState<
    readonly { id: number; mensagem: string }[]
  >([]);
  const proximaFalha = useRef(0);
  const cursorAtual = useRef<NotificacaoId | null>(null);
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

  const receber = useCallback(
    (notificacao: Notificacao, origem: "fluxo" | "acao") => {
      setProjecao((atual) => {
        const anterior = atual.itens.find((item) => item.id === notificacao.id);
        if (anterior === undefined) {
          if (origem === "acao") return atual;
          return {
            ...atual,
            naoLidas: atual.naoLidas + Number(notificacao.lidaEm === null),
            itens: [notificacao, ...atual.itens].sort((a, b) =>
              b.criadaEm.localeCompare(a.criadaEm),
            ),
          };
        }
        const aviso = conciliar(anterior, notificacao);
        const lidaAgora = anterior.lidaEm === null && aviso.lidaEm !== null;
        return {
          ...atual,
          naoLidas: atual.naoLidas - Number(lidaAgora),
          itens: atual.itens.map((item) =>
            item.id === aviso.id ? aviso : item,
          ),
        };
      });
    },
    [],
  );

  useEffect(() => {
    let ativo = true;
    comPrazo(30_000, "Prazo excedido ao carregar avisos", (signal) =>
      cliente.notificacoes.caixa(primeiraPaginaAvisos, { signal }),
    ).then(
      (caixa) => {
        if (!ativo) return;
        cursorAtual.current = caixa.cursor;
        setFalhaConexao(null);
        setProjecao((atual) => {
          const anteriores = new Map(
            atual.itens.map((item) => [item.id, item]),
          );
          let naoLidas = caixa.naoLidas;
          const itens = caixa.itens.map((item) => {
            const anterior = anteriores.get(item.id);
            if (anterior === undefined) return item;
            if (item.lidaEm === null && anterior.lidaEm !== null) naoLidas--;
            return conciliar(anterior, item);
          });
          return { itens, naoLidas, estado: "lida", falha: null };
        });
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
  }, [cliente, tentativa]);

  const pronta = projecao.estado === "lida";

  useEffect(() => {
    if (!pronta) return;
    const controle = new AbortController();
    const escutar = async () => {
      const cursor = cursorAtual.current;
      const fluxo = await cliente.notificacoes.acompanhar(
        { cursor },
        { signal: controle.signal },
      );
      for await (const notificacao of fluxo) {
        if (controle.signal.aborted) return;
        receber(notificacao, "fluxo");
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
