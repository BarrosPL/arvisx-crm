/**
 * O QUE ACONTECEU COM UM CARTÃO, em palavras.
 *
 * Uma fonte só para dois leitores: o cartão na tela (a rota de confirmar
 * devolve a frase pronta) e o Vix (o bloco `ESTADO DOS CARTÕES`, em
 * `estado-dos-cartoes.ts`). Assim a tela e o assistente nunca contam coisas
 * diferentes do mesmo clique.
 *
 * A frase sai do que a capacidade DEVOLVEU, nunca do que foi pedido: sem
 * resultado legível, a frase é a neutra ("Feito."), e o que não se sabe não
 * é afirmado.
 */

type Traduzir = (texto: string) => string;

const objeto = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Frase curta do desfecho de um cartão EXECUTADO. */
export function frasesDoResultado(capacidade: string, resultado: unknown, t: Traduzir): string {
  const r = objeto(resultado);
  switch (capacidade) {
    case "etapa_criar":
      return r.criada === true ? t("A etapa foi criada no funil.") : t("Feito.");
    case "modelo_de_mensagem_criar":
      return r.criado === true ? t("O modelo de mensagem foi criado.") : t("Feito.");
    case "conhecimento_criar_perguntas": {
      if (r.criado !== true) return t("Feito.");
      const n = typeof r.perguntas === "number" ? r.perguntas : null;
      const base = n === null ? t("O material foi criado.") : `${t("O material foi criado com")} ${n} ${n === 1 ? t("pergunta e resposta.") : t("perguntas e respostas.")}`;
      return r.indexacao_habilitada === false ? `${base} ${t("A busca nos materiais ainda não está ativa nesta empresa.")}` : base;
    }
    case "equipe_pronta_instalar": {
      if (r.instalado === true) {
        return t("A equipe foi montada em modo ensaio: nada é enviado aos seus clientes até você ativar e conectar o WhatsApp.");
      }
      const aviso = typeof r.aviso === "string" && r.aviso.trim() !== "" ? ` ${r.aviso.trim()}` : "";
      return `${t("A equipe não foi montada.")}${aviso}`;
    }
    case "funil_montar": {
      if (r.montado === true) return t("O funil foi montado. Ele já aparece na tela Funis.");
      const aviso = typeof r.aviso === "string" && r.aviso.trim() !== "" ? ` ${r.aviso.trim()}` : "";
      return `${t("O funil não foi trocado.")}${aviso}`;
    }
    case "agente_testar": {
      if (r.testado !== true) {
        const aviso = typeof r.aviso === "string" && r.aviso.trim() !== "" ? ` ${r.aviso.trim()}` : "";
        return `${t("O teste não rodou.")}${aviso}`;
      }
      if (r.situacao !== "respondeu") return t("O agente rodou, mas não deu uma resposta que dê para usar.");
      const fala = typeof r.resposta_do_agente === "string" ? r.resposta_do_agente.trim() : "";
      const conferencia =
        r.conferencia_de_texto === "passou" ? t("A conferência de texto passou.") : t("A conferência de texto não passou.");
      return fala === "" ? `${t("O agente respondeu.")} ${conferencia}` : `${t("O agente respondeu:")} “${fala}” ${conferencia}`;
    }
    default:
      return t("Feito.");
  }
}
