"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import { PROVEDORES } from "@/lib/ai/pontos/provedores";
import { CircleNotch } from "@/lib/ui/icons";

import { renameAgentAction } from "../../../_actions";
import { ModelPicker } from "../../_components/ModelPicker";
import { fraseDoErro, salvarNoRascunho } from "./salvar";
import type { AgenteDaTela, CredencialDaTela, VersaoDaTela } from "./tipos";

type Provedor = (typeof PROVEDORES)[number]["id"];

const MINIMO_DAS_INSTRUCOES = 10;
const MAXIMO_DAS_INSTRUCOES = 20_000;

/**
 * Aba Instruções (seção 9.1): nome, o que a empresa quer nas respostas (o tom
 * de voz vem escrito no texto inicial) e o modelo. Instruções e modelo vão para
 * o RASCUNHO; valem nos comentários depois de Publicar. As regras de segurança
 * da plataforma não aparecem aqui: ficam fora do alcance da empresa.
 */
export function AbaInstrucoes({
  agente,
  base,
  rascunho,
  credenciais,
  somenteLeitura,
}: {
  agente: AgenteDaTela;
  base: VersaoDaTela | null;
  rascunho: VersaoDaTela | null;
  credenciais: CredencialDaTela[];
  somenteLeitura: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [nome, setNome] = useState(agente.nome);
  const [instrucoes, setInstrucoes] = useState(base?.system_prompt ?? "");
  const [provedor, setProvedor] = useState<Provedor>((base?.provider as Provedor | undefined) ?? "anthropic");
  const [modelo, setModelo] = useState(base?.model ?? "");
  const [credencial, setCredencial] = useState<string | null>(base?.credential_id ?? null);
  const [salvando, setSalvando] = useState(false);

  const credenciaisDoProvedor = credenciais.filter((c) => c.provider === provedor);
  const tamanhoOk =
    instrucoes.trim().length >= MINIMO_DAS_INSTRUCOES && instrucoes.trim().length <= MAXIMO_DAS_INSTRUCOES;
  const nomeOk = nome.trim().length >= 1 && nome.trim().length <= 120;
  const versaoMudou =
    instrucoes !== (base?.system_prompt ?? "") ||
    provedor !== base?.provider ||
    modelo !== (base?.model ?? "") ||
    credencial !== (base?.credential_id ?? null);
  const nomeMudou = nome.trim() !== agente.nome;
  const travado = somenteLeitura || salvando;

  async function salvar() {
    setSalvando(true);
    try {
      if (nomeMudou) {
        const r = await renameAgentAction(agente.id, nome.trim());
        if (!r.ok) throw new Error(r.message ?? t("Não foi possível trocar o nome."));
      }
      if (versaoMudou) {
        await salvarNoRascunho(agente.id, rascunho, base, {
          system_prompt: instrucoes,
          provider: provedor,
          model: modelo,
          credential_id: credencial,
        });
      }
      toast.success(versaoMudou ? t("Rascunho salvo. Publique para valer nos comentários.") : t("Nome salvo."));
      router.refresh();
    } catch (erro) {
      toast.error(erro instanceof Error && !("status" in erro) ? erro.message : fraseDoErro(erro, t("Não foi possível salvar. Tente de novo.")));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="nome-do-agente">{t("Nome")}</Label>
          <Input
            id="nome-do-agente"
            value={nome}
            maxLength={120}
            disabled={travado}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="instrucoes-do-agente">{t("O que a empresa quer nas respostas")}</Label>
          <Textarea
            id="instrucoes-do-agente"
            data-testid="instrucoes-do-agente"
            rows={10}
            value={instrucoes}
            maxLength={MAXIMO_DAS_INSTRUCOES}
            disabled={travado}
            onChange={(e) => setInstrucoes(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {t(
              "Escreva o tom de voz e o que o agente deve dizer. Respostas públicas são vistas por todos: peça frases curtas. As regras de segurança da plataforma valem sempre e não aparecem aqui.",
            )}
          </p>
          {!tamanhoOk && (
            <p className="text-xs text-destructive">{t("Escreva pelo menos 10 caracteres.")}</p>
          )}
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="text-sm font-medium">{t("Modelo de IA")}</h2>
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="provedor-do-agente">{t("Empresa de IA")}</Label>
            <select
              id="provedor-do-agente"
              className="rounded-md border bg-background p-2 text-sm"
              value={provedor}
              disabled={travado}
              onChange={(e) => {
                setProvedor(e.target.value as Provedor);
                setModelo("");
                setCredencial(null);
              }}
            >
              {PROVEDORES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-64 flex-1 flex-col gap-1">
            <ModelPicker id="modelo-do-agente" provider={provedor} value={modelo} onChange={setModelo} disabled={travado} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="chave-do-agente">{t("Chave")}</Label>
            <select
              id="chave-do-agente"
              className="rounded-md border bg-background p-2 text-sm"
              value={credencial ?? ""}
              disabled={travado}
              onChange={(e) => setCredencial(e.target.value === "" ? null : e.target.value)}
            >
              <option value="">{t("Chave da instalação")}</option>
              {credenciaisDoProvedor.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label ?? c.provider}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {!somenteLeitura && (
        <div>
          <Button
            data-testid="salvar-instrucoes"
            disabled={!tamanhoOk || !nomeOk || modelo === "" || (!versaoMudou && !nomeMudou) || salvando}
            onClick={() => void salvar()}
          >
            {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
            {t("Salvar")}
          </Button>
        </div>
      )}
    </div>
  );
}
