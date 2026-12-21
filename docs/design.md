# Design

A plataforma usa a **linguagem visual pública da Mind** (cores, tipografia, formas), porque é um produto feito para ela. Não usa o logotipo nem o nome da marca como identidade do produto.

Os valores abaixo foram lidos das variáveis CSS e dos estilos do site público mindinstitute.com.br em 2026-12-19.

## Tokens

### Cores

| Token | Valor | Uso no site | Uso aqui |
|---|---|---|---|
| `dark` | `#13131a` | Texto principal, botão principal, seções escuras | Texto, botão principal, superfícies escuras |
| `light` | `#ffffff` | Fundo | Fundo de cartões |
| `cinza-50` | `#f6f6f9` | Fundo de seções | Fundo da página |
| `cinza-100` | `#e3e3ed` | Linhas | Divisores, bordas sutis |
| `cinza-200` | `#8f8fa3` | Texto secundário | Só texto grande ou ícones (ver contraste) |
| `cinza-300` | `#2c2d3d` | Texto de apoio | Texto secundário |
| `laranja` (coral) | `#ff7057` | Destaques, marca, pilar 01 | Acento principal; jornada **Flow** |
| `coral-escuro` | `#b23e29` | Variação | Coral quando precisa ser texto pequeno |
| `roxo` | `#9843ff` | Pilar 02 | Jornada **Focus** |
| `verde` | `#68ee95` | Pilar 03 | Jornada **Mastery** |
| `check` | `#3fbf6a` | Confirmações | Sucesso, concluído |
| `amarelo` | `#fbf4d0` | Destaques suaves | Avisos, lembretes |

Os três pilares do site já usam coral, roxo e verde, nessa ordem: liderar a si sob pressão, dar sentido ao trabalho, times que falam cedo. Aqui eles viram o **sistema de cores das jornadas** e aparecem em todo lugar onde a jornada aparece: cards, barras de progresso, fontes citadas pelo tutor, gráficos do dashboard.

Tons de fundo de 8% a 16% de cada cor (`#ff705714`, `#ff705729`) para chips e áreas destacadas, como o site faz.

### Contraste (obrigatório)

| Cor | Sobre branco | Sobre `dark` | Regra |
|---|---|---|---|
| coral `#ff7057` | 2,7 | 6,8 | Nunca texto pequeno sobre claro. Use em preenchimento, ícone, texto ≥ 24 px, ou `coral-escuro` (5,8) |
| roxo `#9843ff` | 4,6 | 4,0 | Texto normal ok sobre branco |
| verde `#68ee95` | 1,5 | 12,6 | Nunca texto sobre claro. Preenchimento com texto `dark` por cima |
| `cinza-200` `#8f8fa3` | 3,2 | 5,8 | Não usar em texto de corpo; use `cinza-300` |

### Tipografia

- **Satoshi** (Fontshare), pesos 300 a 900. Fallback: `-apple-system, "Segoe UI", Helvetica, Arial, sans-serif`. Confirmar a licença de uso no momento de instalar.
- Títulos em peso 900 com espaçamento negativo: h1 cerca de 47 px com −0,04 em; h2 cerca de 35 px com −0,035 em; h3 20 a 22 px com −0,025 em.
- Corpo 16 a 17 px, peso 400 a 500, até cerca de 70 caracteres por linha.
- Rótulos pequenos ("eyebrow") em caixa alta com espaçamento `.04em`, em coral, acima de títulos de seção.
- Uma palavra ou o ponto final do título em coral é a assinatura do site; usar com parcimônia, só em títulos de destaque.

### Forma

| Token | Valor |
|---|---|
| Raio de cartão | 24 px |
| Raio de quadro | 20 px |
| Botões, chips, badges | Pílula (100 px) |
| Ícones redondos | 50% |
| Sombras | Quase nenhuma; cartões se separam por fundo, não por borda ou sombra. Sombra só em elemento flutuante: `0 12px 32px #13131a24` |
| Movimento | `cubic-bezier(.22, 1, .36, 1)`, 420 ms para revelar; desligado com `prefers-reduced-motion` |
| Altura da barra de navegação | 72 px |

## Princípios

1. **Calma antes de densidade.** O público está sob pressão; a interface não pode somar ruído. Muito espaço, uma ação principal por tela, nada piscando.
2. **A jornada é a cor.** Coral, roxo e verde significam Flow, Focus e Mastery em qualquer tela. Cor nunca é decoração solta.
3. **Fundo separa, borda não.** Cartões brancos sobre `cinza-50`, cantos de 24 px, sem contorno pesado.
4. **Escuro para agir.** Botão principal em pílula `dark`; secundário em pílula branca com borda fina.
5. **Aprender, aplicar, refletir é estrutura visível.** Os três blocos da aula têm tratamento próprio e reconhecível.
6. **Privacidade se vê.** A tarja de mascaramento, as mensagens de etapa do tutor e o "por que estou vendo isso?" fazem parte do visual, não são texto de rodapé.
7. **Celular primeiro.** Alvos de toque de 44 px, navegação inferior no app do aluno, leitura confortável numa mão.
8. **Painel admin é sóbrio.** Mesmos tokens, densidade maior, números grandes em peso 900, gráficos com as cores das jornadas.

## Skills de design para os agentes

Quem implementar o front deve usar, nesta ordem:

1. **`frontend-design`** (oficial da Anthropic, repositório `anthropics/skills`): direção estética intencional, evita a cara genérica de interface feita por IA.
2. **Impeccable** (`pbakaus/impeccable`): funciona em várias plataformas de agentes; usa arquivos de contexto `PRODUCT.md` e `DESIGN.md` e tem comandos de auditoria técnica e crítica de UX. Este documento serve de base para o `DESIGN.md` dele.
3. **`frontend-ui-engineering`** (`addyosmani/agent-skills`): acessibilidade, responsividade e uma lista explícita de padrões de "estética de IA" a evitar.

Regra para os agentes: tokens só daqui; nenhuma cor, fonte ou raio fora desta tabela sem decisão registrada.
