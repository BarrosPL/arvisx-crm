/**
 * AS SEÇÕES DO PAINEL DO CONTATO — abrir a seção antes de ler o bloco.
 *
 * O painel do contato é uma pilha de seções recolhíveis, como o protótipo
 * aprovado (`components/inbox/SecaoDoPainel.tsx`); as quatro abas do #5472
 * saíram. Toda seção nasce ABERTA, mas a pessoa pode recolher qualquer uma e a
 * escolha fica lembrada no navegador (`inbox_secoes_fechadas`). Um spec que lê
 * um bloco cuja seção ficou fechada mede um corpo com `hidden` e reprova com
 * `received: hidden` — o sintoma certo: o bloco existe, só está recolhido.
 *
 * O conserto é o spec fazer o gesto que a pessoa faz — clicar no título da
 * seção — e NUNCA afrouxar a asserção (nada de `isVisible()` condicional, nada
 * de `skip`). O clique é pelo `data-secao-botao`, que não depende do idioma.
 *
 * O bloco é achado pelo `data-modulo`, o mesmo id que o "Personalizar lateral"
 * grava (`lib/inbox/modulos-da-lateral.ts`): não há uma segunda verdade aqui
 * sobre onde cada bloco mora.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import type { IdModuloDaLateral } from "@/lib/inbox/modulos-da-lateral";

/** O bloco de um módulo no painel visível (o da coluna ou o da gaveta). */
export function blocoDoContato(page: Page, bloco: IdModuloDaLateral): Locator {
  return page.locator(`[data-modulo="${bloco}"]`).filter({ visible: true }).first();
}

/**
 * Abre todas as seções do bloco que estiverem recolhidas e só devolve depois
 * que elas estão marcadas como abertas.
 */
export async function abrirSecaoDoBloco(page: Page, bloco: IdModuloDaLateral): Promise<void> {
  const modulo = page.locator(`[data-modulo="${bloco}"]`);
  await expect(modulo.first(), `o bloco "${bloco}" precisa existir no painel`).toBeAttached({ timeout: 30_000 });
  const fechadas = modulo.locator('[data-secao][data-estado="fechada"] [data-secao-botao]');
  const total = await fechadas.count();
  for (let i = 0; i < total; i += 1) {
    const botao = fechadas.first();
    if (!(await botao.isVisible())) break;
    await botao.click();
  }
  await expect(modulo.locator('[data-secao][data-estado="fechada"]').filter({ visible: true })).toHaveCount(0);
}
