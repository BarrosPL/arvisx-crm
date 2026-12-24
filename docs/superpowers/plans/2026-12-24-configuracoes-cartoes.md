# Configurações em cartões (versão A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O índice `/app/settings` vira cartões com ícone, nome e frase, em grupos com nome.

**Architecture:** A lista de grupos continua numa função só (`secoesDasConfiguracoes`), que o hub e a moldura das subtelas consomem; ela ganha grupos novos e uma `frase` por item. O hub troca a lista seca por cartões.

**Tech Stack:** Next.js 16, React 19, Tailwind 4 (tokens Órbita), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-configuracoes-cartoes-design.md`

## Global Constraints
- Grupos, nesta ordem: Você · Empresa · Vendas e propostas · Agenda · Atendimento e contatos · Integrações · Ajuda · (Outras configurações, só se sobrar tela).
- Frases = as do protótipo `configuracoes-v2/index.html`, literais.
- Visibilidade igual à de hoje (registro, papel, módulo, capacidade, agência, atualização). Nenhuma tela entra ou sai.
- Texto novo com entrada em `lib/i18n/traducoes/en.json` e `lib/i18n/dicionario.ts` (es).
- Celular: um cartão por linha, alvo ≥ 44px, nada sai da tela.

## Review Focus
- Busca por palavra da frase (ex.: "senha") acha Segurança.
- Busca sem resultado mostra "Nenhuma configuração com esse nome.".
- Agente (papel baixo) não vê grupo vazio.
- Tela do registro sem grupo cai em "Outras configurações" (teste de completude existente segue verde).
- Organizações clientes só para agência, no fim de Empresa.

---

### Task 1: Grupos novos e frase por item

**Files:** Modify `components/settings/secoes-das-configuracoes.ts`; Test `tests/unit/configuracoes-orbita.test.tsx`

**Interfaces:** Produces `ItemDasConfiguracoes { href; label; icone; frase?: string }`; `secoesDasConfiguracoes(...)` mesma assinatura.

- [ ] Atualizar o teste "segue o protótipo": ordem `["Você","Empresa","Vendas e propostas","Agenda","Atendimento e contatos","Integrações","Ajuda"]` para admin de plataforma; Integrações contém API Tokens e Servidor MCP externo; `secoes[0].itens[1].frase === "Senha e verificação em duas etapas"`.
- [ ] Rodar `pnpm vitest run tests/unit/configuracoes-orbita.test.tsx` — FAIL.
- [ ] Reescrever `DO_PROTOTIPO` com os grupos e frases; remover `ICONE_DAS_OUTRAS` (itens passam a morar nos grupos); manter o grupo de sobra.
- [ ] Rodar de novo — PASS. Commit.

### Task 2: Hub em cartões + traduções

**Files:** Modify `components/settings/HubDasConfiguracoes.tsx`, `lib/i18n/traducoes/en.json`, `lib/i18n/dicionario.ts`; Test `tests/unit/configuracoes-orbita.test.tsx`

- [ ] Teste: renderiza o hub, digita "senha" na busca, só o link "Segurança" aparece; cada link mostra a frase.
- [ ] FAIL → implementar cartões (grid 3 colunas ≥ lg, 1 coluna no celular, chip de ícone 38px, nome 650, frase muted, seta só no celular, contagem ao lado do título do grupo) e busca em nome+frase → PASS.
- [ ] Traduções en/es dos grupos novos e das frases. `pnpm typecheck`, `pnpm lint`, `pnpm test:unit` (exit 0). Commit, PR, CI completo.
