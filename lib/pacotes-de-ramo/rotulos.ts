/**
 * OS TEXTOS DA TELA DOS MODELOS PRONTOS — um lugar só.
 *
 * Decisão D9 (§0.1 do plano): a pessoa lê "Modelos prontos", "modelo" e
 * "segmento"/"setor". "Pacote" e "ramo" são nomes internos e NUNCA aparecem
 * na tela — `rotulos.test.ts` reprova quem escrever um deles aqui.
 *
 * Os textos são do protótipo aprovado (`docs/arvisx/nichos/prototipo`), na
 * mesma ordem. Toda chave tem espanhol em `lib/i18n/modelos-prontos.ts`.
 */
import type { Peca, SituacaoDoItem } from "./vocabulario";

export const NOME_DA_TELA = "Modelos prontos";
export const FRASE_DA_TELA = "Comece com tudo configurado para o seu tipo de negócio.";

/** As peças, na ordem em que o motor instala (protótipo `pecas()`). */
export const ROTULO_DA_PECA: Record<Peca, string> = {
  funis: "Funis e etapas",
  campos: "Campos do negócio",
  tags: "Tags",
  respostas: "Respostas rápidas",
  agendamentos: "Tipos de agendamento",
  produtos: "Produtos e serviços (sem preço)",
  proposta: "Modelo de proposta",
  metas: "Metas",
  followups: "Follow-ups",
  automacoes: "Automações",
  modelosWhatsapp: "Modelos do WhatsApp oficial",
  equipe: "Equipe de IA pronta",
};

/** A situação de um item em "O que foi instalado". */
export const ROTULO_DA_SITUACAO: Record<SituacaoDoItem, string> = {
  criado: "Criado",
  reaproveitado: "Já era sua",
  renomeado: "Criado com outro nome",
  rascunho: "Rascunho",
  pulado: "Não instalado",
  falhou: "Parou aqui",
  desfeito: "Desfeito",
  arquivado: "Arquivado",
};

/** Por que um item não foi instalado, ou como foi desfeito. */
export const ROTULO_DO_MOTIVO: Record<string, string> = {
  meta_pede_alvo: "A meta pede o alvo da sua empresa: crie em Meta de vendas.",
  automacao_pela_tela: "Monte a regra em Automações; nenhuma dispara antes de você ligar.",
  sem_numero_oficial: "Rascunho, não enviado à Meta. Vai para aprovação quando você ligar o número oficial.",
  funil_nao_instalado: "O funil deste item não foi instalado.",
  funil_ja_tem_ganho: "O funil já tem uma etapa de ganho.",
  funil_ja_tem_perda: "O funil já tem uma etapa de perda.",
  outro_segmento: "A Equipe de IA pronta já tem outro segmento escolhido.",
  perfil_existente: "Só preenchemos o que estava vazio no questionário da Equipe de IA pronta.",
  limite_de_campos: "O funil chegou ao limite de campos.",
  fora_do_plano: "O seu plano não inclui esta parte.",
  conflito_sem_decisao: "Esperando a sua escolha.",
  escolha_da_pessoa: "Você escolheu não instalar.",
  definicao_invalida: "Este campo não pôde ser criado.",
  com_negocios: "Tem negócios dentro: foi arquivado, nada foi apagado.",
  com_agendamentos: "Tem horários marcados: foi arquivado, os horários continuam.",
  estava_ligado: "Estava ligado: foi desligado e guardado.",
  tag_em_uso: "A tag está em negócios: ficou.",
  funil_padrao: "É o funil padrão da empresa: ficou.",
  questionario_da_empresa: "As respostas do questionário são da sua empresa: ficaram.",
  saiu_do_modelo: "Não faz mais parte do modelo.",
};

/** O que a decisão de um conflito faz (modal "já existe"). */
export const ROTULO_DA_DECISAO = {
  usar_existente: "Usar a minha",
  criar_com_sufixo: "Criar com outro nome",
  pular: "Não instalar",
} as const;

export const EXPLICACAO_DA_DECISAO = {
  usar_existente: "Nada muda no que você já tem. O modelo passa a usar o seu.",
  criar_com_sufixo: "Cria com outro nome. O seu continua igual.",
  pular: "Este item fica de fora.",
} as const;

/** Os três jeitos de instalar com o Vix (protótipo: "Como instalar"). */
export const MODOS = [
  { id: "vix_leva", nome: "Me leva até lá", curto: "Me leva", explica: "Você mesmo instala por esta tela. O Vix acende o próximo botão." },
  { id: "vix_comigo", nome: "Faz comigo", curto: "Faz comigo", explica: "O Vix pergunta o que é da sua empresa e você confirma cada parte." },
  { id: "vix_pra_mim", nome: "Faz pra mim", curto: "Faz pra mim", explica: "O Vix usa o seu cadastro, mostra tudo num cartão e você confirma uma vez." },
] as const;

export const NUNCA_FAZ = [
  "Mandar mensagem, agendar ou enviar proposta para o seu cliente",
  "Publicar os agentes ou ligar follow-ups e automações",
  "Enviar modelos para a Meta sem o seu clique",
  "Apagar ou renomear o que você já tem",
] as const;
