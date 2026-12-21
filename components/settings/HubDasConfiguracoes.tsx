import Link from "next/link";

import { Card } from "@/components/ui/card";
import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";

import { rotuloDoItem, type SecaoDasConfiguracoes } from "./secoes-das-configuracoes";

/**
 * O índice de Configurações (`/app/settings`) no desenho "Órbita": título, a
 * empresa ativa e um cartão por grupo, cada um com a lista das telas.
 *
 * Igual ao `#/configuracoes` do protótipo. A busca "Buscar uma configuração…"
 * que o protótipo mostra não entrou: o app não tem esse filtro, e o Ctrl K da
 * casca já acha qualquer tela de Configurações pelo nome (desvio registrado no
 * PLANO, etapa 18).
 */
export function HubDasConfiguracoes({
  secoes,
  nomeDaEmpresa,
  idioma,
}: {
  secoes: SecaoDasConfiguracoes[];
  nomeDaEmpresa: string | null;
  idioma: Idioma;
}) {
  const t = (texto: string) => traduzir(texto, idioma);
  const frase = t("tudo que dá para ajustar, em um lugar");
  return (
    <div className="flex flex-col gap-6 p-6" data-testid="hub-das-configuracoes">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
          {t("Configurações")}
        </h1>
        <p className="mt-1.5 text-base text-text-muted lg:text-lg">
          {nomeDaEmpresa ? `${nomeDaEmpresa} · ${frase}` : frase.charAt(0).toUpperCase() + frase.slice(1)}
        </p>
      </header>

      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))]">
        {secoes.map((secao) => {
          const id = `hub-organizacao-${secao.titulo
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")}`;
          return (
            <Card key={secao.titulo} className="flex flex-col gap-2.5 p-5" aria-labelledby={id} role="region">
              <h2 id={id} className="text-base font-semibold">
                {/* Nome do grupo vem do registro (texto do produto, não dado do operador). */}
                {traduzir(secao.titulo, idioma)}
              </h2>
              <ul className="m-0 grid list-none gap-0.5 p-0">
                {secao.itens.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={t(item.description)}
                        className="flex min-h-10 items-center gap-2.5 rounded-sm px-2 font-medium text-text-muted transition-colors hover:bg-surface-elevated hover:text-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden max-md:min-h-11"
                      >
                        <Icon size={16} weight="regular" aria-hidden className="shrink-0" />
                        <span>{t(rotuloDoItem(item))}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
