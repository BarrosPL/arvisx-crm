"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { BuscarEEscolher, mensagemDeErro, type Opcao } from "@/components/crm-b2b/BuscarEEscolher";
import { useT } from "@/hooks/i18n/useT";
import { LinkIcon } from "@/lib/ui/icons";

interface Estado {
  person: { id: string; full_name: string; email: string | null } | null;
  companies: Array<{
    id: string;
    job_title: string | null;
    is_decision_maker: boolean;
    companies: { id: string; trade_name: string | null; legal_name: string | null } | null;
  }>;
}

function opcaoDePessoa(linha: Record<string, unknown>): Opcao {
  return {
    id: linha.id as string,
    titulo: linha.full_name as string,
    detalhe:
      (Array.isArray(linha.emails) ? (linha.emails as string[]).join(" · ") : null) ||
      (linha.email as string) ||
      null,
  };
}

/**
 * De quem é este telefone (issue #3198). Só existe com o módulo "Empresas e
 * pessoas" ligado: a página decide no servidor e, desligado, este cartão não
 * é montado — nenhum botão, nenhum campo, nenhuma chamada.
 *
 * `podeEditar` segue o piso do PATCH contacts/:id/person (`agent`);
 * `podeCriarPessoa`, o do POST /api/v1/people (`agent`, migration 9370).
 */
export function PessoaDoContato({
  contactId,
  podeEditar,
  podeCriarPessoa = false,
  nomeSugerido = "",
}: {
  contactId: string;
  podeEditar: boolean;
  podeCriarPessoa?: boolean;
  /** O nome do contato, já na busca: o caminho comum é achar ou criar com ele. */
  nomeSugerido?: string;
}) {
  const t = useT();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/v1/contacts/${contactId}/person`);
    const json = await res.json().catch(() => null);
    if (res.ok) setEstado(json.data as Estado);
  }, [contactId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function ligar(personId: string | null) {
    const res = await fetch(`/api/v1/contacts/${contactId}/person`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ person_id: personId }),
    });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (!falha) void load();
    return falha;
  }

  /**
   * O lead do WhatsApp ainda não tem pessoa: cria com o nome digitado e liga
   * este telefone a ela. Se a ligação falhar, a pessoa fica criada sem
   * telefone e a mensagem diz o motivo.
   */
  async function criarPessoa(nome: string) {
    const res = await fetch("/api/v1/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: nome }),
    });
    const falha = await mensagemDeErro(res, t("Não foi possível salvar."));
    if (falha) return falha;
    const json = await res.json().catch(() => null);
    const novoId = json?.data?.id as string | undefined;
    if (!novoId) return t("Não foi possível salvar.");
    return ligar(novoId);
  }

  async function desligar() {
    setErro(null);
    const falha = await ligar(null);
    if (falha) setErro(falha);
  }

  if (!estado) return null;

  // Desenho do protótipo (`#/contatos/c1`, `cardsB2b`, fidelidade de
  // 22/12/2026): título, a frase ou a pessoa, e as ações numa linha embaixo.
  return (
    <CartaoDoKit titulo={t("Pessoa")} data-testid="pessoa-do-contato">
      {estado.person ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/app/people/${estado.person.id}`}
              className="text-[13px] font-semibold hover:underline"
            >
              {estado.person.full_name}
            </Link>
            {podeEditar ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
                  {t("Trocar")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void desligar()}>
                  {t("Desvincular")}
                </Button>
              </>
            ) : null}
          </div>
          {estado.companies.length > 0 ? (
            <ul className="m-0 grid list-none gap-1 p-0 text-[13px] text-text-subtle">
              {estado.companies.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-2">
                  {l.companies ? (
                    <Link href={`/app/companies/${l.companies.id}`} className="hover:underline">
                      {l.companies.trade_name || l.companies.legal_name || l.companies.id}
                    </Link>
                  ) : null}
                  {l.job_title ? <span>· {l.job_title}</span> : null}
                  {l.is_decision_maker ? <Badge variant="neutral">{t("Decisor")}</Badge> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-text-subtle">{t("Sem vínculo empresarial.")}</p>
          )}
        </>
      ) : (
        <>
          <p className="text-[13px] leading-[1.5] text-text-subtle">
            {t("Este telefone ainda não está ligado a uma pessoa.")}
          </p>
          {podeEditar ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setAberto(true)}>
                <LinkIcon size={16} weight="bold" aria-hidden />
                {t("Ligar a uma pessoa")}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {erro ? (
        <p className="text-sm text-error-fg" role="alert">
          {erro}
        </p>
      ) : null}

      <BuscarEEscolher
        aberto={aberto}
        onAbertoChange={setAberto}
        titulo={t("Ligar a uma pessoa")}
        endpoint="/api/v1/people"
        mapear={opcaoDePessoa}
        ocultar={estado.person ? [estado.person.id] : []}
        placeholder={t("Buscar pessoa por nome ou e-mail")}
        buscaInicial={estado.person ? "" : nomeSugerido}
        rotuloConfirmar={t("Vincular")}
        onConfirmar={(p) => ligar(p.id)}
        criarNovo={
          podeCriarPessoa ? { rotulo: t("Criar nova pessoa"), acao: criarPessoa } : undefined
        }
      />
    </CartaoDoKit>
  );
}
