"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/hooks/i18n/useT";
import {
  esquemaDoModelo,
  ICONES_DE_ATALHO,
  MAX_ATALHOS,
  motivoDaRecusaDoModelo,
  TAMANHO_MAXIMO_DO_ROTULO,
  type AtalhoDoCard,
  type IconeDeAtalho,
  type ModoDeDiscagem,
  type RecusaDoModelo,
} from "@/lib/leads/atalhos-do-card";
import { Plus, Trash } from "@/lib/ui/icons";
import { CampoDoForm, SecaoDoForm } from "./_form";

/**
 * O CADASTRO DOS ATALHOS DO CARD (issue #3487) — Configurações › Funis.
 *
 * ─── Por que este arquivo é separado da tela ────────────────────────────────
 *
 * `_client.tsx` já passa de 1.500 linhas; a tela de funis não precisa de mais
 * 120. Aqui ficam só os campos e a marcação do erro; o ESTADO vive no editor do
 * funil, junto dos outros ajustes, porque o "Salvar" é UM só — e um atalho
 * salvo por um botão diferente do resto do formulário é a receita para metade
 * das mudanças ir embora sem ninguém notar.
 *
 * ─── O erro aparece NA LINHA, antes de salvar ───────────────────────────────
 *
 * A regra (`modeloAceito`) é a mesma da gravação e da renderização; aqui ela é
 * aplicada enquanto a pessoa digita. Sem isso o `javascript:` digitado por
 * engano viraria "Erro: validation_failed" no toast — uma frase que não diz
 * qual dos seis campos está errado nem por quê.
 *
 * ─── Por que o `t` entra por PARÂMETRO ─────────────────────────────────────
 *
 * A chave de tradução é o texto em português, e o guarda de espanhol varre o AST
 * procurando `t("…")` com literal. `t(fraseDaRecusa(recusa))` seria uma chave
 * dinâmica — invisível para o guarda e impossível de traduzir sem adivinhar. As
 * frases moram nas funções abaixo, cada uma com o seu literal, do mesmo jeito
 * que `rotuloDoTipo` (`lib/schemas/rotulos-do-campo`) faz na tela de campos.
 */

type Tradutor = (texto: string) => string;

function fraseDaRecusa(recusa: RecusaDoModelo, t: Tradutor): string {
  switch (recusa) {
    case "vazio":
      return t("Informe o endereço do atalho.");
    case "longo":
      return t("O endereço é longo demais.");
    case "invisivel":
      return t("O endereço tem caractere invisível.");
    case "sem_esquema":
      return t("Comece com tel:, http:// ou https://.");
    case "esquema_proibido":
      return t("Só tel:, http:// e https:// são aceitos.");
    case "sem_destino":
      return t("Falta o que vem depois do esquema.");
    case "sem_barras":
      return t("Depois do esquema, escreva // e o endereço.");
    case "marcador_no_dominio":
      return t("O domínio tem de ser fixo: use marcadores só depois da primeira /.");
    case "dominio_sem_ponto":
      return t("Informe um domínio completo, com ponto (ex.: pedidos.empresa.com).");
  }
  // Inalcançável: o switch cobre a união inteira. Existe para o dia em que um
  // código novo entrar em `RecusaDoModelo` sem frase — aí o TypeScript acusa
  // aqui, em vez de a tela mostrar `undefined`.
  return "";
}

function rotuloDoIcone(icone: IconeDeAtalho, t: Tradutor): string {
  switch (icone) {
    case "telefone":
      return t("Telefone");
    case "carrinho":
      return t("Carrinho");
    case "link":
      return t("Link");
    case "boleto":
      return t("Boleto");
    case "documento":
      return t("Documento");
    case "mapa":
      return t("Mapa");
    case "email":
      return t("E-mail");
    case "site":
      return t("Site");
  }
  return "";
}

export function EditorDeAtalhos({
  valor,
  onChange,
  podeEditar = true,
}: {
  valor: AtalhoDoCard[];
  onChange: (proximo: AtalhoDoCard[]) => void;
  podeEditar?: boolean;
}) {
  const t = useT();
  const cheio = valor.length >= MAX_ATALHOS;

  /**
   * Troca UM campo da linha. O `Patch` é tipado, e não um `keyof AtalhoDoCard`
   * com valor `string`: o ícone é uma UNIÃO fechada (`IconeDeAtalho`), e passar
   * o nome do campo + texto solto faria o TypeScript aceitar `icone: "foguete"`
   * — exatamente o valor que a gravação recusa depois.
   */
  function trocar(indice: number, patch: Partial<AtalhoDoCard>) {
    const atual = valor[indice];
    if (!atual) return;
    const proximo = [...valor];
    proximo[indice] = { ...atual, ...patch };
    onChange(proximo);
  }

  return (
    <SecaoDoForm
      data-testid="editor-de-atalhos"
      titulo={t("Atalhos do card")}
      subtitulo={t("O limite é de seis atalhos por funil.")}
    >
      <div className="grid gap-2.5">
      {valor.map((atalho, i) => {
        const recusa = motivoDaRecusaDoModelo(atalho.url);
        const ehTel = esquemaDoModelo(atalho.url) === "tel:";
        return (
          <div key={`atalho-${i}`} className="grid gap-4 md:grid-cols-2" data-testid={`atalho-${i}`}>
            <CampoDoForm rotulo={t("Rótulo do atalho")} htmlFor={`atalho-rotulo-${i}`}>
              <Input
                id={`atalho-rotulo-${i}`}
                aria-label={`${t("Rótulo do atalho")} ${i + 1}`}
                placeholder={t("Rótulo (Ligar)")}
                maxLength={TAMANHO_MAXIMO_DO_ROTULO}
                value={atalho.rotulo}
                disabled={!podeEditar}
                onChange={(e) => trocar(i, { rotulo: e.target.value })}
              />
            </CampoDoForm>
            <CampoDoForm rotulo={t("Ícone do atalho")}>
              <Select
                value={atalho.icone}
                disabled={!podeEditar}
                onValueChange={(icone) => trocar(i, { icone: icone as IconeDeAtalho })}
              >
                <SelectTrigger aria-label={`${t("Ícone do atalho")} ${i + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ICONES_DE_ATALHO.map((icone) => (
                    <SelectItem key={icone} value={icone}>
                      {rotuloDoIcone(icone, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CampoDoForm>
            <CampoDoForm
              rotulo={t("Endereço do atalho")}
              htmlFor={`atalho-url-${i}`}
              dica={
                recusa !== null ? (
                  <span className="text-error-fg" role="status">
                    {fraseDaRecusa(recusa, t)}
                  </span>
                ) : (
                  t("Comece com tel:, http:// ou https://.")
                )
              }
            >
              {/* Os marcadores aceitos ficam na dica do campo (ao passar o
                  mouse): {{telefone}}, {{nome}}, {{primeiro_nome}}, {{email}},
                  {{documento}} e os campos personalizados como {{chave}}. */}
              <Input
                id={`atalho-url-${i}`}
                aria-label={`${t("Endereço do atalho")} ${i + 1}`}
                placeholder={t("tel:{{telefone}} ou https://…?cliente={{erp_id}}")}
                title={t(
                  "Botões no card do negócio que abrem outro sistema com o dado do cliente já preenchido. Aceitam tel:, http:// e https://. Marcadores: {{telefone}}, {{nome}}, {{primeiro_nome}}, {{email}} e {{documento}}; campos personalizados entram como {{chave}}, {{lead.chave}} ou {{contact.chave}}.",
                )}
                className="font-mono"
                spellCheck={false}
                value={atalho.url}
                disabled={!podeEditar}
                aria-invalid={recusa !== null}
                onChange={(e) => trocar(i, { url: e.target.value })}
              />
            </CampoDoForm>
            {/*
              A FORMA do telefone (2ª fatia da #3487) só faz sentido em `tel:`.
              Num `https://…?fone={{telefone}}` o número é DADO, não alvo de
              discagem, e tirar o `55` ali gravaria no ERP um telefone que não
              é o do contato. O padrão é `completo` (o E.164 de sempre).
            */}
            {ehTel ? (
              <CampoDoForm
                rotulo={t("Discagem do atalho")}
                dica={t("Sem o código do país é o que o PABX costuma discar: DDD + número.")}
              >
                <Select
                  value={atalho.discagem ?? "completo"}
                  disabled={!podeEditar}
                  onValueChange={(modo) => trocar(i, { discagem: modo as ModoDeDiscagem })}
                >
                  <SelectTrigger aria-label={`${t("Discagem do atalho")} ${i + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="completo">{t("Com o código do país")}</SelectItem>
                    <SelectItem value="sem_pais">{t("Sem o código do país (DDD + número)")}</SelectItem>
                  </SelectContent>
                </Select>
              </CampoDoForm>
            ) : null}
            <div className={ehTel ? "md:col-span-2" : "grid content-end"}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`${t("Remover atalho")} ${atalho.rotulo || i + 1}`}
                disabled={!podeEditar}
                onClick={() => onChange(valor.filter((_, j) => j !== i))}
              >
                <Trash size={16} aria-hidden />
                {t("Remover atalho")}
              </Button>
            </div>
          </div>
        );
      })}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!podeEditar || cheio}
          onClick={() => onChange([...valor, { rotulo: "", icone: "link", url: "" }])}
        >
          <Plus size={16} aria-hidden />
          {t("Adicionar atalho")}
        </Button>
      </div>
    </SecaoDoForm>
  );
}
