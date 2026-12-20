import type { AgendamentoDuravel } from "@mind/contrato";
import { DurableObject } from "cloudflare:workers";

const chaveRegistro = "agendamento";

/** Um identificador por operação agendada, sem varredura global nem dados de negócio. */
export abstract class AgendaDuravel<
  Ambiente,
  Acao,
> extends DurableObject<Ambiente> {
  protected abstract executar(
    agendamento: AgendamentoDuravel<Acao>,
  ): Promise<void>;

  async agendar(agendamento: AgendamentoDuravel<Acao>): Promise<void> {
    await this.ctx.storage.transaction(async (transacao) => {
      await transacao.put(chaveRegistro, agendamento);
      await transacao.setAlarm(Date.parse(agendamento.executarEm));
    });
  }

  async cancelar(): Promise<void> {
    await this.ctx.storage.transaction(async (transacao) => {
      await transacao.deleteAlarm();
      await transacao.delete(chaveRegistro);
    });
  }

  override async alarm(): Promise<void> {
    const agendamento =
      await this.ctx.storage.get<AgendamentoDuravel<Acao>>(chaveRegistro);
    if (agendamento === undefined) return; // Entrega repetida ou operação cancelada.
    if (Date.now() < Date.parse(agendamento.executarEm)) {
      throw new Error("O alarme chegou antes de seu vencimento");
    }
    await this.executar(agendamento);
    await this.ctx.storage.delete(chaveRegistro);
  }
}
