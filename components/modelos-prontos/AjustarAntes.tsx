"use client";
/**
 * "Ajustar antes de instalar" — protótipo, modal `editar` (aberto pelo botão
 * "Ajustar antes" do cartão do "Faz pra mim").
 *
 * Troca o atalho e o texto de uma resposta rápida do modelo ANTES do clique em
 * Instalar. Nada é gravado aqui: o ajuste vai junto do pedido de instalação, e
 * o motor registra o item como da empresa (`lib/pacotes-de-ramo/motor/ajustes.ts`).
 */
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/hooks/i18n/useT";
import type { AjusteDeResposta, AjustesDoPedido } from "@/lib/pacotes-de-ramo/motor/ajustes";
import type { PacoteDeRamo } from "./dados";
import { ModalPequeno } from "./partes";

const ATALHO = /^\/[a-z0-9-]{1,39}$/;

export function AjustarAntes({
  aberto,
  aoFechar,
  modelo,
  ajustes,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  modelo: PacoteDeRamo;
  ajustes: AjustesDoPedido;
  aoSalvar: (chave: string, ajuste: AjusteDeResposta) => void;
}) {
  const t = useT();
  const respostas = modelo.respostasRapidas;
  const [chave, setChave] = useState(respostas[0]?.chave ?? "");
  const atual = respostas.find((r) => r.chave === chave);
  const salvo = ajustes[`respostas:${chave}`];
  const [atalho, setAtalho] = useState(salvo?.atalho ?? atual?.atalho ?? "");
  const [texto, setTexto] = useState(salvo?.texto ?? atual?.texto ?? "");

  function escolher(nova: string) {
    const r = respostas.find((x) => x.chave === nova);
    const s = ajustes[`respostas:${nova}`];
    setChave(nova);
    setAtalho(s?.atalho ?? r?.atalho ?? "");
    setTexto(s?.texto ?? r?.texto ?? "");
  }

  const atalhoValido = ATALHO.test(atalho.trim());
  const textoValido = texto.trim().length > 0 && texto.length <= 1000;
  if (!atual) return null;

  return (
    <ModalPequeno
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={t("Ajustar antes de instalar")}
      descricao={`${t("Respostas rápidas")} · ${atalho || atual.atalho}`}
      rodape={
        <>
          <Button variant="secondary" onClick={aoFechar}>
            {t("Cancelar")}
          </Button>
          <Button
            disabled={!atalhoValido || !textoValido}
            onClick={() => {
              aoSalvar(chave, { atalho: atalho.trim(), texto: texto.trim() });
              aoFechar();
            }}
          >
            {t("Salvar")}
          </Button>
        </>
      }
    >
      {respostas.length > 1 ? (
        <div className="grid gap-1.5">
          <Label htmlFor="ajuste-qual">{t("Qual resposta rápida")}</Label>
          <select
            id="ajuste-qual"
            className="h-10 rounded-md border border-border-control bg-surface px-2"
            value={chave}
            onChange={(e) => escolher(e.target.value)}
          >
            {respostas.map((r) => (
              <option key={r.chave} value={r.chave}>
                {ajustes[`respostas:${r.chave}`]?.atalho ?? r.atalho}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="ajuste-atalho">{t("Atalho")}</Label>
        <Input id="ajuste-atalho" value={atalho} maxLength={40} onChange={(e) => setAtalho(e.target.value.toLowerCase())} aria-invalid={!atalhoValido} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ajuste-texto">{t("Texto")}</Label>
        <Textarea id="ajuste-texto" rows={5} value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} aria-invalid={!textoValido} />
        <span className="text-xs text-text-muted">{t("O que você mudar aqui conta como seu: atualizações do modelo não mexem mais neste texto.")}</span>
      </div>
    </ModalPequeno>
  );
}
