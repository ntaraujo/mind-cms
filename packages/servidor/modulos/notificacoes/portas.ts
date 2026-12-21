import type {
  AparelhoNotificacaoId,
  AcaoRapida,
  CaixaNotificacoes,
  ContextoAutenticado,
  EmpresaId,
  EventoAoVivoId,
  EventoDaEmpresa,
  EventoDominio,
  InscricaoPush,
  Notificacao,
  NotificacaoId,
  PaginaEntrada,
  PreferenciasNotificacao,
  TipoNotificacao,
  UsuarioId,
} from "@mind/contrato";
import type { Effect } from "effect";
import type { TransacaoComContexto } from "../../src/banco/servico";

export interface RepositorioNotificacoes {
  readonly registrarAgenda: (
    transacao: TransacaoComContexto,
    evento: Extract<EventoDominio, { tipo: "evento.agendado" }>,
  ) => Effect.Effect<boolean, Error>;
  readonly registrarFato: (
    transacao: TransacaoComContexto,
    evento: EventoDaEmpresa,
    usuarioId: UsuarioId,
  ) => Effect.Effect<boolean, Error>;
  readonly registrarAparelho: (
    contexto: ContextoAutenticado,
    inscricao: InscricaoPush,
  ) => Effect.Effect<AparelhoNotificacaoId, Error>;
  readonly caixa: (
    contexto: ContextoAutenticado,
    pagina: PaginaEntrada,
  ) => Effect.Effect<CaixaNotificacoes, Error>;
  readonly ler: (
    contexto: ContextoAutenticado,
    id: NotificacaoId,
  ) => Effect.Effect<
    {
      readonly acaoOriginal: AcaoRapida | null;
      readonly concluida: boolean;
    } | null,
    Error
  >;
  readonly marcarLida: (
    contexto: ContextoAutenticado,
    id: NotificacaoId,
    concluirAcao: boolean,
  ) => Effect.Effect<Notificacao | null, Error>;
  readonly marcarTodasLidas: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<{ readonly naoLidas: number }, Error>;
  readonly preferencias: (
    contexto: ContextoAutenticado,
  ) => Effect.Effect<PreferenciasNotificacao, Error>;
  readonly ajustarPreferencias: (
    contexto: ContextoAutenticado,
    preferencias: PreferenciasNotificacao,
  ) => Effect.Effect<PreferenciasNotificacao, Error>;
  readonly criar: (
    transacao: TransacaoComContexto,
    evento: EventoDaEmpresa,
    usuarioId: UsuarioId,
    dados: Omit<Notificacao, "id" | "criadaEm" | "lidaEm">,
  ) => Effect.Effect<void, Error>;
  readonly aceita: (
    transacao: TransacaoComContexto,
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    tipo: TipoNotificacao,
  ) => Effect.Effect<boolean, Error>;
  readonly confirmarInscricao: (
    transacao: TransacaoComContexto,
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    eventoId: EventoAoVivoId,
  ) => Effect.Effect<void, Error>;
  readonly inscrito: (
    transacao: TransacaoComContexto,
    empresaId: EmpresaId,
    usuarioId: UsuarioId,
    eventoId: EventoAoVivoId,
  ) => Effect.Effect<boolean, Error>;
}

export interface FontesNotificacoes {
  readonly alunosElegiveis: (
    evento: Extract<EventoDominio, { tipo: "evento.agendado" }>,
  ) => Effect.Effect<readonly UsuarioId[], Error>;
  readonly lembreteDaAula: (
    evento: Extract<EventoDominio, { tipo: "aula.concluida" }>,
  ) => Effect.Effect<
    { readonly titulo: string; readonly acao: string } | null,
    Error
  >;
}
