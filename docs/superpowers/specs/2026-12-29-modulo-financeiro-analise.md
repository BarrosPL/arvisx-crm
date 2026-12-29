# Módulo Financeiro — análise crítica das telas (29/12/2026)

Revisão do protótipo `docs/arvisx/prototipo/financeiro/index.html` e do desenho em
`2026-12-29-modulo-financeiro-design.md`. A pergunta é: **o que melhorar e o que falta** para
três tipos de usuário:

- **Dono:** abre uma vez por dia e quer saber se está tudo bem.
- **Financeiro:** passa o dia lançando, dando baixa e cobrando.
- **Agente de IA por token:** lê e grava pelo MCP e pela REST.

As comparações usam três referências:

- o XFIN, a partir do levantamento `augusto-xfin-para-crm-20261229.md`, ou seja, o que uma empresa real usa hoje;
- o mercado de PME no Brasil: Conta Azul, Omie, Granatum, Nibo;
- o mercado de PME em Portugal: Moloni, InvoiceXpress, TOConline e Vendus.

Cada achado traz: o que é, por que importa, a prioridade e o tipo. A prioridade é **agora** (entra antes ou junto da fase 1), **fase 2** ou **depois**. O tipo é **reorganização** ou **função nova**. Só os itens de clareza e organização sem função nova foram aplicados no protótipo. Os de função nova ficam aqui como proposta, e quem decide é o Lucas.

Os fatos de mercado têm a fonte ao lado. Parte das fontes é material do próprio fornecedor. Onde
algo não foi confirmado, está dito.

---

## 1. Os cinco achados mais importantes

1. **O formulário de lançamento não pede categoria nem cliente.** Sem isso, a DRE da fase 2 nasce vazia e A receber não sabe "quem deve". A API já aceita os dois campos (`account_plan_id`, `contact_id`); só a tela não pede. Prioridade: **agora**. Tipo: função nova pequena (expõe na tela um campo que já existe).
2. **Os totais de "Vencidos" são somados na tela a partir de até 500 linhas** (`todosOsVencidos` em `app/app/faturamento/_client.tsx`). Uma empresa com mais de 500 títulos vencidos vê um número errado, sem aviso. Prioridade: **agora**, junto da divisão em A receber e A pagar. Tipo: correção (o total passa a vir do servidor).
3. **Fornecedor não existe como pessoa.** A pagar filtra "pessoa" pelos contatos do CRM, e fornecedor não é contato hoje: no XFIN há 563 pessoas, e o ensaio achou 567 sem contato. Sem resolver isso, A pagar não responde "quanto devo a quem". Prioridade: **fase 2**. Tipo: função nova (decisão de modelo).
4. **Fiscal: o CRM deve integrar, não emitir.** No Brasil, a NFS-e nacional é obrigatória desde 2026 e muda por nota técnica. Em Portugal, só software certificado pela AT pode emitir fatura. O módulo precisa de um lugar para guardar a nota ou fatura emitida fora (número, PDF, estado), ligada ao título. Prioridade: **depois**, mas o lugar no título deve ser previsto já. Tipo: função nova (integração).
5. **Editar, cancelar e estornar existem para o agente (MCP), mas não na tela.** A tela só tem "Remover". Resultado: o financeiro humano faz menos do que o agente, o contrário do esperado. É o caso Luiza (R$ 500 → R$ 700) e Zinaite (parcelar) do XFIN. Prioridade: **agora**. Tipo: função nova na tela (a regra já existe em `lib/financeiro/lancamentos.ts`).

---

## 2. Tela por tela

### 2.1 Visão geral

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| "A receber em 30 dias" e "Vencidos" podiam ser lidos como somáveis | O dono soma os dois cartões e conta o vencido em dobro | **aplicado no protótipo**: a nota diz "sem os vencidos" | reorganização |
| Saldo por conta não existe hoje em nenhuma tela nem no MCP (só o saldo **inicial** é gravado; o corrente é derivado) | É a primeira pergunta do dono ("quanto tenho no banco") e do agente | agora (leitura derivada, sem tabela) | função nova pequena (leitura) |
| Falta "o que está para cair na conta hoje/amanhã" separado dos 30 dias | O financeiro trabalha por dia, não por mês | depois | reorganização (filtro de data) |
| Sem visão consolidada entre empresas (o XFIN tem filiais; no CRM cada empresa é uma organização) | Um dono com três empresas abre três vezes | depois | função nova |
| Sem conversão de moeda (BRL + EUR) | Correto não somar moedas, mas o dono quer "quanto tenho no total" | depois (opcional, câmbio do dia como estimativa e sempre marcado como estimativa) | função nova |

### 2.2 A receber

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| A contagem "Em aberto" não incluía os vencidos, mas a lista incluía | O número do botão e a lista discordavam | **aplicado no protótipo** | reorganização |
| "Recebido no período" sem dizer qual período (a data é de vencimento, não de pagamento) | Quem recebeu hoje um título de novembro não o acha | **aplicado no protótipo**: o cartão diz "com vencimento no período". A proposta é ter também um filtro por data de pagamento | reorganização + função nova (filtro) |
| Filtros em duas linhas no desktop | Ocupa a dobra da tela | **aplicado no protótipo**: conta e moeda foram para "Conta, moeda" | reorganização |
| Formulário sem cliente e sem categoria | Ver achado 1 | agora | função nova pequena |
| Editar vencimento e descrição, cancelar, estornar e parcelar só pelo MCP | Ver achado 5. Parcelar (o caso Zinaite: € 738 em € 150) hoje é cancelar e criar N títulos à mão | agora (editar, cancelar, estornar); fase 2 (parcelar atômico) | função nova na tela |
| Baixa parcial, juros, multa e desconto | O XFIN tem títulos "PagoParcial" (6 bloqueiam a migração). No mercado, é o mínimo esperado: a Conta Azul faz baixa automática com juros, multa e desconto em boleto e Pix ([Conta Azul](https://contaazul.com/funcionalidades/gestao-financeira-2)) | fase 2 (já no desenho) | função nova |
| Comprovante é só link (`proof_url`) | Quem recebe Pix quer anexar o PDF ou a foto | fase 2 | função nova (Storage) |
| Régua de cobrança | É diferencial no mercado ([Conta Azul](https://contaazul.com/funcionalidades/gestao-financeira-2), [Omie](https://www.omie.com.br/blog/gerenciador-financeiro-como-escolher-o-ideal-para-pmes/index.md)). O CRM já tem WhatsApp, agentes e follow-ups: o título vencido pode virar tarefa ou follow-up para o agente de cobrança, sem módulo novo. É a vantagem própria do CRM sobre um ERP | depois (fase 3) | função nova (ligação) |
| Link de pagamento ou boleto (Asaas e outros) ligado ao título | O `external_provider` já aceita `asaas`, `pix` e `reduniq`. Falta gerar a cobrança pelo título | depois | função nova (integração) |
| Exportar a lista em planilha | O XFIN exporta, e o contador pede | fase 2 | função nova pequena |
| Documento da pessoa (CPF/CNPJ, NIF) não aparece na lista | Contador e cobrança procuram por documento. A importação do XFIN casa pessoa por CPF | depois | reorganização (o campo existe no contato?) — conferir |

### 2.3 A pagar

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| Fornecedor não é pessoa | Ver achado 3. Proposta: o contato ganha a marca "fornecedor", em vez de um cadastro paralelo, porque um mesmo CNPJ/NIF pode ser cliente e fornecedor | fase 2 | função nova |
| "Pagar" sem escolher a conta de saída nem a data | Hoje a baixa usa a data de hoje e a conta do lançamento. A baixa com data passada (`paid_on`) existe no MCP desde a 9854, mas não na tela | agora (o modal de baixa da fase 2 resolve; pode entrar antes, sem a parte parcial) | função nova na tela |
| Fatura de cartão de crédito (várias compras que vencem num dia) | O XFIN usa "fatura" como marcador. Sem isso, a pauta de pagamentos mostra 15 linhas em vez de uma | depois | função nova |
| Alçada: lançamento ou baixa do agente acima de um valor pedir confirmação de quem é responsável | O caso real é a "trava de ordem do Dr." do agente financeiro. Serve a qualquer cliente que deixe um agente pagar contas | fase 2 | função nova (regra por organização) |

### 2.4 Vendas

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| "Vendas" (negócios ganhos) e "Faturado" (comandas) e "Entrou" (lançamentos pagos) são três números de venda diferentes em três telas | O dono compara e acha que está errado. O Resumo já explica Faturado × Entrou, mas Vendas não se explica | agora | reorganização (uma frase em cada tela dizendo de onde vem o número) |
| A venda ganha não gera "a receber" | No funil, o negócio ganho de R$ 10 mil não aparece em A receber até alguém lançar à mão. Em ERP de mercado a venda gera a conta a receber | fase 2 | função nova (opcional por funil; o `/api/v1/vendas` já registra a venda) |

### 2.5 Honorários

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| As parcelas de honorários não entram em A receber | O levantamento do XFIN diz: "outro módulo, sem baixa ligada ao caixa". O escritório vê os honorários num lugar e o caixa em outro | fase 2 | função nova (a parcela vira título com `source_ref`) |
| Só aparece com o módulo instalado | Correto, e mantido | — | — |

### 2.6 Relatórios

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| DRE por categoria | É o mínimo esperado no Brasil ([Conta Azul DRE](https://contaazul.com/dre), [Granatum](https://www.planilhadefluxo.com.br/comparativo)) e o XFIN tem. Depende do achado 1: sem categoria no lançamento, a DRE fica toda em "Sem categoria" | fase 2 (já no desenho) | função nova |
| Caixa × competência sem explicação | O dono não sabe qual escolher | **aplicado no protótipo**: frase explicando os dois | reorganização |
| No celular, a DRE de três meses saía da tela (rolagem lateral) | Fere a regra "nada sai da tela" | **aplicado no protótipo**: um mês por vez no celular | reorganização |
| Centro de custo e rateio | É mínimo no mercado ([Conta Azul](https://contaazul.com/funcionalidades/plano-de-contas-financeiro-contabil)). Serve, por exemplo, à "Braga dentro da Perrotti": uma empresa com duas frentes | depois | função nova |
| Fluxo projetado não mostra os vencidos | Quem não recebeu ainda pode pagar. Fica à parte, como dito na tela | — | decisão: manter assim |
| Orçamento × realizado | É diferencial ([Granatum](https://www.divulganinja.com.br/blog/alternativas-a-conta-azul/)) | depois | função nova |

### 2.7 Cadastros

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| O "Plano de contas" chama cada item de "plano" ("Adicionar plano") | O mercado e o usuário chamam de **categoria** | proposta: trocar o texto para "Adicionar categoria". Não apliquei, porque é texto que já está no ar e a regra é manter o texto | reorganização (texto) |
| Categoria sem hierarquia nem código | A VNE criou 135 categorias com o código do XFIN no nome ("1.2 Prestação de serviços") | fase 2: `code` e grupo da DRE (no desenho) | função nova |
| Catálogo e recorrências só se criam por sessão | O agente não consegue criar a conta ou a categoria que falta, e trava a importação | fase 2 (no desenho, item 6) | função nova (rota/MCP) |
| Forma de pagamento sem taxa da maquininha | Cartão entra bruto, e a taxa some do resultado | depois | função nova |

---

## 3. O módulo como um todo

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| Teto de 15 itens no menu | O grupo soma 7 itens. Ver o design, seção 12 | agora (decisão) | reorganização |
| As duas portas (tela e agente) ainda divergem | O MCP edita, cancela, estorna e filtra por direção; a tela não. A REST lista sem filtro de direção | agora | reorganização + função na tela |
| Conciliação por arquivo | Formatos por país: Brasil usa OFX ([Conta Azul](https://contaazul.com/blog/extrato-ofx/)); Portugal usa CSV, camt.053 e MT940 ([Revolut](https://help.revolut.com/pt-PT/business/help/managing-my-business/viewing-my-account-statements/how-to-get-a-monthly-statement/), [Santander PT](https://www.Santander.pt/pdfs/pdfs-empresas/netbanco-empresas-ajuda-online/netbanco-empresas-ajuda-online-layout-ficheiros/formatos-exportacao-extratos/ajudaNBE_MT940.pdf)). Não achei banco português com OFX. O protótipo aceita OFX, CSV e camt.053; o MT940 fica para depois | fase 2 | função nova |
| Conexão automática com o banco (Open Finance) | Hoje é quase o mínimo no Brasil ([Conta Azul](https://contaazul.com/funcionalidades/conciliacao-bancaria)) | depois | função nova (integração) |
| Importar títulos genérico, não "do XFIN" | O produto é para muitos clientes, e cada um vem de um sistema diferente | fase 2 (no desenho) | função nova |

### 3.1 Fiscal: integrar, não emitir

**Brasil (NFS-e)**

- Desde 1º/01/2026, todo município tem de aceitar a NFS-e no padrão nacional (LC 214/2025, art. 62, §7º; [Receita Federal](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/reforma-tributaria-do-consumo/curso/material-de-apoio/5deg-modulo-cfc-rfb-obrigacoes-acessorias-documentos-fiscais-nfs-e-hermano.pdf)).
- ME e EPP do Simples emitem pelo padrão nacional desde 1º/11/2026 (Res. CGSN 191/2026; [LegisWeb](https://www.legisweb.com.br/noticia/?id=34185)).
- Em 2026 a nota tem campos de IBS e CBS ([Diário do Comércio](https://diariodocomercio.com.br/legislacao/empresas-servicos-regras-ibs-cbs/)).
- O layout muda por nota técnica, com revisões até dez/2026 ([NT 009](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/nt-009-se-cgnfse-v1-02.pdf)).
- Emitir direto exige certificado A1 por cliente e acompanhar cada município.
- **Conclusão:** integrar com um emissor por API.
  - Confirmados: Focus NFe, que tem endpoint de NFS-e nacional ([Focus](https://focusnfe.com.br/guides/nfse/municipios-integrados/municipios-da-nfse-nacional/)), e PlugNotas ([Tecnospeed](https://blog.tecnospeed.com.br/consulta-nfse-nacional-no-plugnotas/)).
  - Não confirmados: eNotas e NFE.io para emissão.

**Portugal (fatura)**

- Só programa certificado pela AT emite fatura (Portaria 363/2010; [Portal das Finanças](https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/legislacao/diplomas_legislativos/Documents/Portaria_363_2010.pdf)).
- A comunicação à AT vai até o dia 5 do mês seguinte ([FAQ AT](https://info.portaldasfinancas.gov.pt/pt/apoio_contribuinte/questoes_frequentes/pages/faqs-00978.aspx)).
- ATCUD e QR code são obrigatórios.
- A assinatura qualificada em PDF foi adiada para 2027, e há proposta de adiar para 2028. Não confirmei se a proposta foi aprovada.
- **Conclusão:** o CRM não pode emitir fatura em Portugal. Deve criar a fatura por API num software certificado e guardar o número, o PDF e o estado. Têm API: InvoiceXpress (certificado nº 192, [API](https://invoicexpress.com/api/)), Vendus ([API](https://www.vendus.pt/ws/v1.0/overview.doc)) e Moloni (OAuth2; não achei a documentação oficial).
  - Esta conclusão é uma inferência das regras acima: a AT não traz uma frase literal dizendo isto.

**O que o módulo prevê:**

- O título ganha um vínculo de "documento fiscal emitido fora", com provedor, número, PDF e estado.
- A integração vem depois.
- Nada de numeração fiscal no CRM.

### 3.2 O agente de IA por token

| Achado | Por que importa | Prioridade | Tipo |
|---|---|---|---|
| `financeiro_resumo` não devolve saldo por conta nem vencidos | O agente que responde ao dono "quanto tenho e quem me deve" precisa de três chamadas e soma por conta própria | agora (mesma leitura da Visão geral) | função nova pequena (leitura) |
| Toda tela nova precisa de uma ferramenta equivalente: DRE, fluxo, conferir extrato, importar | É a regra "mesma regra nas duas portas" | fase 2 | função nova |
| Escrita na REST só por sessão | Integradores sem MCP não lançam. A decisão de 17/09 é converter rota por rota | depois (sob demanda) | função nova |
| Recibo idempotente na importação e na baixa | O agente repete chamadas (há espera de 62 s no teto). O `Idempotency-Key` já existe no lançar; falta na baixa parcial e na importação | fase 2 | função nova |
