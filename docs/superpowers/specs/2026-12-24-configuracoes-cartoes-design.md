# Configurações em cartões com frase (versão A) — design curto

Aprovado pelo Lucas em 24/12/2026, entre três versões mostradas no protótipo
`docs/arvisx/prototipo/configuracoes-v2/index.html` (fora do git, no clone de trabalho).

## Intenção
O índice de Configurações (`/app/settings`, aberto pelo menu) estava igual ao protótipo
Órbita, mas feio: cartões por grupo com lista seca e um grupo "Outras configurações"
com 13 telas misturadas. Ele quer a tela mais bonita e mais fácil de achar as coisas.

## Abordagens consideradas
- **A · Cartões com frase (escolhida):** cada configuração vira um cartão com ícone,
  nome e uma frase curta; grupos com nome e contagem; 3 colunas no computador, uma
  por linha no celular.
- B · Grupos à esquerda + painel do grupo à direita, com a situação de cada item.
  Exige dado novo por item (plano, versão, conexão) e esconde os outros grupos.
- C · Cartão da conta no topo + listas agrupadas com ícones coloridos. Mais limpa,
  porém sem as frases que ajudam a achar.

## O que muda
- Grupos: Você · Empresa · Vendas e propostas · Agenda · Atendimento e contatos ·
  Integrações · Ajuda. As 13 telas de "Outras configurações" e as duas de "Acesso por
  sistemas" vão para esses grupos; "Configurar cadências" e "Tipos de link do contato"
  saem de Empresa para Atendimento e contatos.
- Cada item ganha uma frase (texto do protótipo, aprovado junto).
- A busca procura no nome e na frase.
- O menu lateral das subtelas (`MolduraDasConfiguracoes`) usa a mesma lista de grupos.

## O que não muda
- Quem vê cada item (registro + papel + módulo + capacidade + agência + atualização).
- Endereços das telas. Nenhuma tela entra ou sai.
- Tela nova sem grupo cai em "Outras configurações", no fim (nenhuma função some).

## Fora de escopo
Situação por item (versão B), cartão da conta (versão C), dashboards (trabalho à parte).
