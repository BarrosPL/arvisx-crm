# Planos do ArvisX CRM

Referência do que está no ar e de como mexer nos planos em **/admin/cobranca**.
Atualizado em 22/12/2026 (antes, este arquivo descrevia Essencial, Standard e
Premium, que já tinham saído da vitrine).

**Oferta no ar desde 27/11/2026: três planos, Start, Growth e Scale**, em euro,
para o mercado de Portugal, todos mensais e com o preço **+ IVA** (o preço
cadastrado no plano é SEM IVA). Foram criados por
`docs/arvisx/ci/PLANOS-NOVOS-2026-11.sql`, que rodou em produção nessa data, e
os textos foram escritos na tela de /admin/cobranca.

Nenhum plano é criado por seed nem por migration. O preço, os limites e os
textos vêm sempre do cadastro do plano (`cobranca_planos`); a página inicial
(crm.arvisx.com.br, `app/page.tsx`) lê esse cadastro, e o código não tem valor
nem texto de plano escrito. A exceção é a oferta fixa da página
(`lib/landing/links.ts`): "7 dias de teste grátis" e "Sem cartão de crédito".

| | Start | Growth | Scale |
|---|---|---|---|
| Preço mensal (+ IVA) | €147,90 | €247,90 | €347,90 |
| Números conectados (canais) | até 3 | até 6 | até 12 |
| Pessoas | até 5 | até 10 | até 25 |
| Conversas com IA por ciclo (franquia) | 300 | 800 | 1.500 |
| Teto de custo de IA por ciclo | US$ 12 | US$ 32 | US$ 60 |
| Telas | todas (perfil Completa) | todas | todas |
| Equipe de IA pronta | incluída | incluída | incluída |
| Teste grátis | 15 dias | 15 dias | 15 dias |
| Selo na página | | Mais escolhido | |

- Os limites valem de verdade: não há plano com canais ou pessoas ilimitados, e
  a página não pode prometer "ilimitado" (o teste `app/page.test.tsx` cobra).
- A IA vem incluída, dentro da franquia e do teto; usar a chave própria de IA é
  opcional. Quando a franquia acaba, a IA do plano para até o próximo ciclo.
- Todas as telas em todos os planos (`interface_settings = {"preset":"completa"}`):
  o que muda de um plano para outro é número de canais, pessoas e franquia de IA.
- A página do Vix vale em todo plano e não aparece no seletor de telas (decisão do
  dono em 22/12/2026: o cartão dele aparece no hub de IA de todo plano; quem decide
  se o assistente vale é a trava do Vix, e ele não liga o motor de IA).
- As integrações Feegow, Loja Integrada e Yampi (vindas do Deskcomm 1.146+) valem
  em todo plano e não aparecem no seletor de telas (decisão do dono em 27/12/2026).
  Quem decide se aparecem é o módulo opcional de cada uma, que nasce desligado:
  qualquer plano pode ligar.
- Nenhum plano marca "Inclui os agentes de IA feitos sob medida": os Agentes
  Arvisx são contratados fora do plano.
- Sem garantia de reembolso: a página não anuncia garantia (decisão do dono em
  22/12/2026). "Cancele quando quiser" continua.
- A Black Friday (novembro de 2026) acabou; a Equipe de IA pronta continua em
  todos os planos, agora sem selo de promoção.

## Textos de cada plano (como estão no cadastro)

Campos do formulário em "Textos do plano": Descrição curta, Para quem é, O que
tem (uma frase por linha), O que não tem e Como funciona. Lidos na página no ar
em 22/12/2026. "Para quem é" e "Como funciona" abaixo são resumo; o texto exato
está em /admin/cobranca.

### Start

- Descrição curta: Seu WhatsApp vendendo desde o primeiro dia.
- Para quem é (resumo): quem quer sair do improviso e reunir atendimento, vendas e IA num lugar só.
- Como funciona (resumo): todas as telas e franquia de IA de até 300 conversas por mês.
- O que tem:
  - Todas as telas do Arvisx liberadas
  - IA atendendo até 300 conversas por mês
  - Até 3 canais e 5 pessoas

### Growth

- Descrição curta: O plano de quem já vende e quer escalar com a IA.
- Para quem é (resumo): equipes que atendem em vários canais e querem a IA trabalhando o mês inteiro.
- Como funciona (resumo): tudo do Start, com franquia de IA quase três vezes maior.
- O que tem:
  - Tudo do Start
  - Quase 3 vezes mais IA: 800 conversas por mês
  - Até 6 canais e 10 pessoas

### Scale

- Descrição curta: A IA no centro da sua operação.
- Para quem é (resumo): operações com muitos canais e equipe grande, que não podem deixar cliente sem resposta.
- Como funciona (resumo): tudo do Growth, com franquia de IA de até 1.500 conversas por mês.
- O que tem:
  - Tudo do Growth
  - IA atendendo até 1.500 conversas por mês
  - Até 12 canais e 25 pessoas

## Planos que saíram da vitrine

- **Essencial, Standard e Premium** (€59,90 · €129,90 · €199,90, de 12/11 a
  27/11/2026): fora da vitrine desde a publicação de Start, Growth e Scale. Quem
  ainda assina um deles continua nele. A divisão de telas por degrau desses
  planos continua escrita em `tests/helpers/distribuicao-dos-planos.ts`
  (conferida por `tests/unit/planos-distribuicao-das-telas.test.ts`), mas não
  vale para os planos no ar, que liberam todas as telas.
- **Equipe Completa** (€499,90): arquivado em 12/11/2026, sem assinantes, não
  recriar. Era prestação de serviço; virou o serviço à parte Agentes Arvisx. O
  que ficou no código só para ele (lista "Equipe Completa aguardando contato",
  e-mail da migration 9804, frase "Ao sair do Equipe Completa…") não dispara mais.

## Agentes Arvisx (serviço à parte)

Agentes de IA desenvolvidos pela equipe Arvisx depois de entender a operação do
cliente, conectados a essa operação: ao Arvisx CRM ou aos sistemas que ele já usa.

- **Não depende do Arvisx CRM nem de plano.** Vale para quem usa o Arvisx CRM em
  qualquer plano (inclusive o Start) e para quem usa outras ferramentas. Não
  escrever que os agentes são "integrados ao CRM".
- **Começa por uma reunião** de 30 minutos (/agendar; o botão fica na seção
  "Agentes Arvisx" da página inicial). Depois da reunião a equipe envia a
  proposta, com escopo, prazo e valor.
- **Sem preço público.** O valor é orçado na reunião e cobrado fora da Stripe e
  fora da cobrança do CRM. Não crie plano nem preço para os Agentes Arvisx em
  /admin/cobranca.
- **Sem prometer quantidade nem funções fixas.** O nome do assistente é o do
  cliente, e o agente se apresenta como assistente virtual.
- Nos Agentes Arvisx, a IA usa a credencial do próprio cliente (nos planos, a IA vem incluída com franquia).

## Quem cuida dos agentes de IA

Regra comercial (Lucas e Dr. Renan): em qualquer plano, a gestão e a
configuração dos agentes de IA dentro da plataforma são do cliente. A Arvisx só
desenvolve soluções personalizadas pelo serviço à parte Agentes Arvisx.

Desde 25/11/2026 (Tarefa 8) o aviso também diz quem paga a IA: ela vem incluída
em todos os planos, com uma franquia mensal de conversas com IA, e a chave
própria é opcional. O aviso não cita nome de plano.

A reunião não depende de plano cadastrado: /agendar e o botão da seção dos
Agentes Arvisx na página inicial funcionam mesmo sem nenhum plano em
/admin/cobranca.

Esse aviso NÃO é texto de plano e não se cola em /admin/cobranca: é fixo, mora em
`lib/cobranca/quem-cuida-dos-agentes.ts` e aparece igual na página inicial (abaixo
dos planos) e no comparativo dos planos (fim do teste, Assinar, Plano e cobrança).
É só texto: nenhum plano limita a quantidade de agentes que o cliente cria.

## Teste de 15 dias

> **26/12/2026: a página voltou a dizer 7 dias** (landing aprovada pelo dono em
> 26/12/2026; `OFERTA.trial` = "7 dias de teste grátis"). O código **não** mexeu
> no `trial_dias` dos planos: se o cadastro de produção estiver com 15 (o script
> abaixo foi rodado), a página e o cadastro dizem números diferentes até alguém
> ajustar o `trial_dias` dos planos oferecidos e do padrão em /admin/cobranca.
> A tabela acima mostra o que o cadastro tinha em 22/12; confira o atual lá.

Decisão do dono em 22/12/2026: o teste grátis passa de 7 para **15 dias**, sem
cartão de crédito e sem garantia de reembolso.

- O prazo mora no plano (`cobranca_planos.trial_dias`), não no código. O gatilho
  `fn_trial_na_criacao_da_org` grava `trial_ate = agora + trial_dias` quando a
  empresa nasce, então o número vale para **contas novas**.
- Para trocar em produção: `docs/arvisx/ci/TESTE-15-DIAS-2026-12.sql` (põe 15
  nos planos oferecidos e no padrão do cadastro). Rode junto com o deploy do
  texto novo da página, para a página e o cadastro dizerem o mesmo número.
- **Quem já está em teste não muda:** o script não toca em
  `cobranca_assinaturas`, e o `trial_ate` delas continua o de 7 dias. Para
  estender o teste de alguém, faça à parte (Admin › Tenants › cobrança).
- O texto da página ("15 dias de teste grátis") sai de `OFERTA.trial`, em
  `lib/landing/links.ts`.
