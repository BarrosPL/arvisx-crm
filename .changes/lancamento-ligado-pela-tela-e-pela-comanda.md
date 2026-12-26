---
impacto: capacidade_nova
secao: corrigido
titulo: Lançamento ligado ao cliente e ao negócio pela tela e pela comanda
---

O "Novo lançamento" do Faturamento ganhou os campos **Cliente** (com busca por nome ou telefone)
e **Negócio** (os negócios do cliente escolhido). Os dois são opcionais. Aberto com o Faturamento
filtrado por um cliente ou por um negócio (os links do bloco "Financeiro" da ficha), o lançamento
já vem ligado a ele, e aparece na lista que a tela está mostrando.

O lançamento que nasce da **comanda** (a finalização e o estorno) passa a herdar o cliente da
comanda e, quando a comanda foi aberta pelo ganho, o negócio que a abriu. Ele aparece no bloco
"Financeiro" da ficha do contato e do negócio. Os lançamentos de comanda que já existiam ganham o
vínculo que faltava; nenhum valor, conta ou data muda.

A atualização aplica sozinha a migration 9852; nada a fazer na VPS.
