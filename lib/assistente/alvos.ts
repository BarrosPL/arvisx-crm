/**
 * OS BOTÕES QUE O VIX PODE APONTAR NA TELA.
 *
 * O Vix "mostra" um botão acendendo um anel em volta dele; nunca clica. Para o
 * modelo não inventar botão, a lista é FECHADA aqui: cada item diz em que tela
 * (href do catálogo de navegação) e com que texto o botão aparece, e em que
 * arquivo esse texto está escrito. O painel procura o botão pelo TEXTO visível
 * (traduzido para o idioma da pessoa), então nenhuma tela precisa de marcação
 * extra. Se alguém renomear o botão, a cerca `tests/unit/assistente-alvos.test.ts`
 * quebra o build em vez de o Vix apontar para o nada.
 *
 * Módulo PURO: só dados e uma busca. Pode ser importado por cerca e por tela.
 */

export interface AlvoDeBotao {
  /** A tela, como no catálogo de navegação. */
  tela: string;
  /** O texto do botão como a pessoa lê (chave de tradução, em português). */
  rotulo: string;
  /** O arquivo em que `t("<rotulo>")` está escrito; a cerca confere. */
  arquivo: string;
}

export const ALVOS_DE_BOTAO: readonly AlvoDeBotao[] = [
  { tela: "/app/kanban", rotulo: "Novo funil", arquivo: "app/app/kanban/_client.tsx" },
  {
    tela: "/app/settings/tenant/pipelines",
    rotulo: "Acrescentar etapa ao fim",
    arquivo: "app/app/settings/tenant/pipelines/_stages.tsx",
  },
  { tela: "/app/templates", rotulo: "Nova resposta rápida", arquivo: "app/app/templates/_components/TemplatesClient.tsx" },
  { tela: "/app/ai/agents", rotulo: "Criar novo", arquivo: "app/app/ai/agents/_components/AgentsList.tsx" },
  {
    tela: "/app/ai/agents",
    rotulo: "Montar minha equipe em minutos",
    arquivo: "app/app/ai/agents/_components/EquipeProntaDestaque.tsx",
  },
  { tela: "/app/ai/knowledge/sources", rotulo: "Adicionar material", arquivo: "app/app/ai/knowledge/sources/_client.tsx" },
  { tela: "/app/ai/credentials", rotulo: "Adicionar credencial", arquivo: "app/app/ai/credentials/_components/CredentialsList.tsx" },
  { tela: "/app/ai/equipe-pronta", rotulo: "Instalar a equipe", arquivo: "app/app/ai/equipe-pronta/_components/Revisao.tsx" },
  { tela: "/app/ai/equipe-pronta", rotulo: "Ativar para todos os contatos", arquivo: "app/app/ai/equipe-pronta/_components/Painel.tsx" },
  { tela: "/app/connections", rotulo: "Conectar novo WhatsApp", arquivo: "components/connections/ConnectionsClient.tsx" },
  { tela: "/app/contacts", rotulo: "Novo contato", arquivo: "app/app/contacts/_client.tsx" },
  { tela: "/app/contacts", rotulo: "Importar CSV", arquivo: "app/app/contacts/_client.tsx" },
  { tela: "/app/team", rotulo: "Convidar membros", arquivo: "app/app/team/page.tsx" },
  { tela: "/app/settings/tenant/agenda", rotulo: "Novo tipo de agendamento", arquivo: "app/app/settings/tenant/agenda/_client.tsx" },
  { tela: "/app/agenda", rotulo: "Novo agendamento", arquivo: "app/app/agenda/_client.tsx" },
];

function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Os botões conhecidos de uma tela, pelo texto que a pessoa lê. */
export function botoesDaTela(href: string): string[] {
  return ALVOS_DE_BOTAO.filter((a) => a.tela === href).map((a) => a.rotulo);
}

/**
 * Acha o botão pelo nome que o modelo escreveu (sem acento, sem caixa, aceita
 * "parte do nome"). Devolve o texto EXATO do catálogo, ou `null` se a tela não
 * tem esse botão na lista.
 */
export function procurarBotao(href: string, nome: string): string | null {
  const procurado = semAcento(nome);
  if (procurado.length < 3) return null;
  const daTela = ALVOS_DE_BOTAO.filter((a) => a.tela === href);
  const exato = daTela.find((a) => semAcento(a.rotulo) === procurado);
  if (exato) return exato.rotulo;
  const parcial = daTela.filter((a) => semAcento(a.rotulo).includes(procurado) || procurado.includes(semAcento(a.rotulo)));
  return parcial.length === 1 ? (parcial[0]?.rotulo ?? null) : null;
}
