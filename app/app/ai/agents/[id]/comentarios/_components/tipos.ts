/** Os dados que a página do agente de comentários entrega às abas. */
export interface VersaoDaTela {
  id: string;
  version_number: number;
  status: string;
  system_prompt: string;
  provider: string;
  model: string;
  credential_id: string | null;
  knowledge_source_ids: string[] | null;
  published_at: string | null;
}

export interface AgenteDaTela {
  id: string;
  nome: string;
  published_version_id: string | null;
  paused_at: string | null;
  archived_at: string | null;
}

export interface ConexaoDaTela {
  id: string;
  rede: "instagram" | "facebook";
  nome: string;
  /** O modo dos comentários da conexão: off = Desligado, registrar = Registrando, real = Ativo. */
  modo: "off" | "registrar" | "real";
}

export interface FunilDaTela {
  id: string;
  nome: string;
  etapas: Array<{ id: string; nome: string }>;
}

export interface FonteDaTela {
  id: string;
  name: string;
  source_type: string;
}

export interface CredencialDaTela {
  id: string;
  provider: string;
  label: string | null;
}
