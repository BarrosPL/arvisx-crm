# Etapa 3 do onboarding — prova pela tela

Capturas tiradas pelo e2e `tests/e2e/assistente-implantacao-pela-tela.spec.ts` no CI do PR #38
(Supabase local com o `baseline.sql`, `next build` + `next start`, conta de teste nova).
Protótipo aprovado: `docs/arvisx/prototipo/vix-painel/onboarding-visual.html`.

1. O mapa da implantação: cinco estações, a atual marcada AGORA, os opcionais à parte.
   ![Mapa de estações](1-mapa-de-estacoes.png)
2. "Faz pra mim" aberto no passo atual: a frase do Vix, as sugestões e o campo livre.
   ![Faz pra mim](2-faz-pra-mim.png)
3. "Me leva até lá": a tela de Agentes e o cartão de guia do passo 1. A captura saiu com a tela
   ainda carregando, antes do botão da Equipe pronta aparecer, então o holofote não está nela;
   o e2e confere o holofote só quando o plano mostra esse botão.
   ![Cartão de guia](3-cartao-de-guia.png)
4. O fechamento: funil montado (8 etapas, lidas do funil padrão) e a primeira conversa
   respondida pela IA, além do agente, do WhatsApp e dos contatos.
   ![Fechamento](4-fechamento.png)
