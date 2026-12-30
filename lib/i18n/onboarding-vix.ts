/**
 * Os textos do ONBOARDING CONDUZIDO PELO VIX (plano de 27/12/2026). Arquivo
 * próprio para não disputar linha com o dicionário. `es` obrigatório; `en`
 * acompanha. A chave é o texto em português.
 */
export const TEXTOS_ONBOARDING_VIX = {
  // Fase 1: a trava "o Vix não diz que fez sem a ferramenta ter rodado" (lib/assistente/afirmacoes.ts).
  "Ainda não fiz essa mudança: ela só acontece quando você confirmar o cartão acima.": {
    es: "Todavía no hice ese cambio: solo ocurre cuando confirmes la tarjeta de arriba.",
    en: "I haven't made that change yet: it only happens when you confirm the card above.",
  },
  "Ainda não fiz essa mudança. Se quiser, eu preparo um cartão para você confirmar.": {
    es: "Todavía no hice ese cambio. Si quieres, preparo una tarjeta para que la confirmes.",
    en: "I haven't made that change yet. If you want, I'll prepare a card for you to confirm.",
  },
} as const;
