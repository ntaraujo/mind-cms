# Orquestração dos agentes

Como o trabalho flui entre o coordenador humano e agentes de várias plataformas, cada um com seus próprios limites de uso.

## Papéis

| Papel | Quem | Faz | Não faz |
|---|---|---|---|
| Coordenador | Humano | Define o estado final, abre e prioriza issues, escolhe qual agente pega cada uma, faz o merge | Não implementa no lugar dos agentes |
| Implementador | Um agente | Trabalha numa issue, abre o PR | Não aprova o próprio PR, não sai da issue |
| Revisor independente | Outro agente | Revisa o PR contra as leis, o estado final e a issue | Não implementa a correção; aponta e devolve |

**Independente** significa: contexto limpo, sem a conversa nem o raciocínio do implementador. Pode ser um subagente novo na mesma plataforma (subagentes que não herdam o contexto do pai), outra sessão, ou outra plataforma. Não serve um fork da sessão do implementador nem um agente que recebeu dele um resumo do trabalho.

## Dois modos de trabalho

**Modo orquestrador** (uma plataforma que suporta subagentes, coordenada de perto pelo humano):

```
Coordenador humano
  └─ Agente orquestrador (uma sessão principal)
       ├─ Implementador A ──► ao terminar ──► Revisor A (subagente novo, contexto limpo)
       ├─ Implementador B ──► ao terminar ──► Revisor B
       └─ ...
```

- O orquestrador distribui issues entre implementadores simultâneos, um por issue.
- Quando um implementador termina, o orquestrador abre um **revisor novo**, sem o contexto do implementador, que lê só `AGENTS.md`, `docs/revisao.md`, a issue e o diff.
- O revisor nunca é o próprio implementador nem um fork dele; é um subagente novo, aberto pelo orquestrador, que recebe só os arquivos de regra, a issue e o diff.
- Defeito encontrado: o revisor descreve; o orquestrador pergunta ao implementador a causa e a correção que propõe, confere com as leis, autoriza, e a correção volta para nova revisão.
- O orquestrador não lê código para decidir; cobra explicações e confere contra as leis. Quem lê o código é o revisor.
- O PR é aberto antes de acionar o revisor. Todo parecer fica comentado no PR no GitHub, identificado como **"Revisão independente — <plataforma/modelo>"**.
- O orquestrador confere se cada apontamento do revisor faz sentido e está no escopo; pode aceitar, pedir esclarecimento ou recusar com justificativa registrada no PR. Revisão fora do escopo não vira tarefa.

**Modo distribuído** (plataformas diferentes trabalhando pelo GitHub, sem orquestrador comum): o ciclo por issue e PR descrito abaixo, com o revisor acionado pelo coordenador em outra plataforma.

Nos dois modos: um PR por issue, revisão aprovada antes do merge, merge feito pelo coordenador ou por um subagente integrador de contexto limpo. Regras operacionais de paralelismo em [`paralelismo.md`](paralelismo.md).

## Fonte da verdade

- **O que construir**: `docs/` (estado final, módulos, arquitetura, decisões).
- **O que está em andamento**: issues e PRs do GitHub.
- **Como trabalhar**: [`AGENTS.md`](../AGENTS.md).

Toda comunicação entre agentes acontece por arquivos do repositório, issues e comentários de PR. Nada combinado fora disso vale.

## Issues

Cada issue é uma unidade que um agente termina sozinho. Usa o template e traz:

- **Objetivo** em uma frase.
- **Seções do estado final** que ela implementa (links).
- **Módulo** afetado (um só, salvo issue de contrato ou de documentação).
- **Fora do escopo**, explícito.
- **Como verificar**: typecheck e o roteiro manual pelo fluxo real.
- **Dependências** de outras issues, se houver.

Rótulos:

| Rótulo | Uso |
|---|---|
| `modulo:<nome>` | Módulo afetado |
| `contrato` | Mudança no pacote de contrato |
| `ui` | Front |
| `docs` | Mudança no estado final ou nas regras |
| `pronta` | Pode ser pega |
| `em-andamento` | Um agente está nela (comentário diz qual) |
| `em-revisao` | PR aberto aguardando revisor |
| `bloqueada` | Precisa do coordenador |

Uma issue tem um implementador por vez. Para pegar, o agente comenta e o coordenador troca o rótulo.

## Ciclo de uma issue

```
pronta → em-andamento → PR aberto → em-revisao → (devolvida → em-andamento) → aprovada → merge pelo coordenador
```

1. Coordenador marca `pronta` e indica a plataforma.
2. Implementador comenta que começou, trabalha no branch, abre PR.
3. Coordenador aciona o revisor independente numa sessão nova, apontando o PR e [`revisao.md`](revisao.md).
4. Revisor comenta o resultado no PR: aprovado ou devolvido com a lista de problemas.
5. Devolvido: o implementador (ou outro, se o primeiro estiver sem limite) corrige no mesmo branch e pede nova revisão.
6. Aprovado: coordenador faz merge.

## Trabalho em paralelo

- Issues em módulos diferentes andam em paralelo sem conflito, por desenho.
- Mudança de contrato vem antes das issues que dependem dela.
- O front anda contra o mock enquanto o servidor é implementado.
- Conflito de merge se resolve no branch do PR mais novo, sem mudar o que o outro PR já aprovado fez.

## Limites de uso e troca de agente

Cada plataforma tem cota própria. Quando um agente acaba o limite no meio da issue:

1. Ele (ou o coordenador) deixa um comentário de passagem na issue: o que foi feito, o que falta, onde parou, decisões tomadas.
2. Faz commit do que compila.
3. Outro agente continua a partir do comentário e do branch.

Agentes mais braçais recebem issues práticas e bem delimitadas; issues de desenho e revisão vão para modelos mais fortes.

## Fases

As fases são decididas depois do estado final, num documento próprio, como consequência dele. Cada fase é um alvo para um conjunto de agentes; quando a fase, ou uma parte dela, fica pronta, ela chega por PR e passa pela revisão. As fases, dependências e lanes paralelas ficam em [`fases.md`](fases.md).
