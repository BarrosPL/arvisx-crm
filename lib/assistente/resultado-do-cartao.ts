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
      // O destino diz o que falta para o material chegar a quem atende (o motor só lê os
      // materiais listados na versão do agente).
      if (r.destino === "equipe") return `${base} ${t("Ele chega aos agentes da Equipe pronta quando você atualizar a equipe.")}`;
      if (r.destino === "agentes") return `${base} ${t("Ele entrou no rascunho dos agentes escolhidos e vale depois que você publicar.")}`;
      return base;
    }
    case "equipe_atualizar": {
      if (r.atualizada === true) return t("A Equipe pronta foi atualizada: os agentes já usam a versão nova.");
      return `${t("A Equipe pronta não foi atualizada.")}${avisoDe(r)}`;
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
    case "agenda_dia_fechar":
      if (r.registrado === true) return r.acao === "abrir" ? t("O horário foi aberto na agenda.") : t("O dia foi fechado na agenda.");
      return `${t("A agenda não foi alterada.")}${avisoDe(r)}`;
    default: {
      const desfecho = DESFECHOS[capacidade];
      if (!desfecho) return t("Feito.");
      if (r[desfecho.campo] === true) return t(desfecho.feito);
      if (r[desfecho.campo] === false) return `${t(desfecho.naoFeito)}${avisoDe(r)}`;
      return t("Feito.");
    }
  }
}

const avisoDe = (r: Record<string, unknown>): string =>
  typeof r.aviso === "string" && r.aviso.trim() !== "" ? ` ${r.aviso.trim()}` : "";

/**
 * As configurações da onda 1 (agenda, funil, respostas rápidas, etiquetas,
 * publicação): cada uma devolve um campo booleano; `true` é a frase de feito,
 * `false` a de não feito com o aviso do código da tela.
 */
const DESFECHOS: Record<string, { campo: string; feito: string; naoFeito: string }> = {
  agenda_tipo_criar: {
    campo: "criado",
    feito: "O tipo de agendamento foi criado. Ele já aparece na Agenda.",
    naoFeito: "O tipo de agendamento não foi criado.",
  },
  agenda_tipo_editar: {
    campo: "alterado",
    feito: "O tipo de agendamento foi alterado.",
    naoFeito: "O tipo de agendamento não foi alterado.",
  },
  agenda_horarios_definir: {
    campo: "definido",
    feito: "Os horários de atendimento foram salvos.",
    naoFeito: "Os horários de atendimento não foram salvos.",
  },
  agenda_prazos_alterar: {
    campo: "alterado",
    feito: "Os prazos da agenda foram alterados.",
    naoFeito: "Os prazos da agenda não foram alterados.",
  },
  funil_criar: { campo: "criado", feito: "O funil foi criado. Ele já aparece na tela Funis.", naoFeito: "O funil não foi criado." },
  funil_alterar: { campo: "alterado", feito: "O funil foi alterado.", naoFeito: "O funil não foi alterado." },
  etapa_alterar: { campo: "alterada", feito: "A etapa foi alterada.", naoFeito: "A etapa não foi alterada." },
  resposta_rapida_editar: {
    campo: "alterada",
    feito: "A resposta rápida foi alterada.",
    naoFeito: "A resposta rápida não foi alterada.",
  },
  etiqueta_criar: { campo: "criada", feito: "A etiqueta foi criada.", naoFeito: "A etiqueta não foi criada." },
  etiqueta_renomear: {
    campo: "renomeada",
    feito: "A etiqueta foi renomeada em todos os contatos e negócios.",
    naoFeito: "A etiqueta não foi renomeada.",
  },
  conhecimento_desativar: {
    campo: "desativado",
    feito: "O material foi arquivado: os agentes deixam de consultá-lo. Ele volta pela tela Conhecimento.",
    naoFeito: "O material não foi arquivado.",
  },
  conhecimento_modo: {
    campo: "alterado",
    feito: "O jeito de o agente consultar os materiais foi trocado. Vale a partir da próxima mensagem.",
    naoFeito: "O modo do agente não foi trocado.",
  },
  agente_publicar: {
    campo: "publicado",
    feito: "O agente foi publicado e já responde clientes nos canais ligados a ele.",
    naoFeito: "O agente não foi publicado.",
  },
};
