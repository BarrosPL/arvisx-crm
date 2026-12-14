"use client";
import { AlertsBell } from "./AlertsBell";
import { AvisoDePropostaEmDestaque } from "./AvisoDePropostaEmDestaque";
import { MobileSidebar } from "./MobileSidebar";
import { TenantSwitcher } from "./TenantSwitcher";
import { UserMenu } from "./UserMenu";
import { SearchTrigger } from "./SearchTrigger";
import { useTelaLarga } from "@/lib/ui/tela-larga";

/**
 * O CABEÇALHO DO CELULAR.
 *
 * Design "Órbita" (etapa 1b): no computador não há barra no topo — os controles
 * globais moram na coluna do menu (`ControlesDoMenu.tsx`). Este cabeçalho só
 * aparece abaixo de `md`, e só monta os controles quando a casca sabe que a tela
 * é estreita (`useTelaLarga() === false`): cada controle existe UMA vez na
 * página. Enquanto a largura é desconhecida, o cabeçalho desenha só o
 * hambúrguer, na mesma altura.
 *
 * O cartão de proposta em destaque continua montado aqui em qualquer largura:
 * ele é um portal flutuante no `body`, então o `md:hidden` do cabeçalho não o
 * esconde. O painel do módulo foi com o botão para a barra lateral (`Sidebar`).
 */
export function TopBar() {
  const telaLarga = useTelaLarga();
  const comControles = telaLarga === false;
  return (
    <header className="folha-topo sticky top-[var(--faixas-de-cima,0px)] z-20 flex h-14 items-center justify-between gap-2 border-b bg-surface px-3 md:hidden" data-casca="topo">
      <div className="flex min-w-0 items-center gap-2">
        <MobileSidebar />
        {comControles ? <TenantSwitcher /> : null}
      </div>
      {/*
        A BUSCA NUNCA FICA COM 0 px DE COLUNA.

        Em 320px o grupo da direita (avisos + menu do usuário) ocupa 200px
        fixos e o da esquerda 92px: sobravam 0px para esta coluna, e o botão
        de 42px transbordava 13px sobre o seletor de organização e 13px
        sobre o sino (medido com `getBoundingClientRect`, issue #5096).
        `min-w-11` só abaixo de 360px: é o piso de largura que o botão
        precisa, e o desenho de 360px para cima continua idêntico.
      */}
      <div
        className="flex min-w-0 flex-1 justify-center max-[359px]:min-w-11 md:max-w-md"
        data-testid="topo-busca"
      >
        {comControles ? <SearchTrigger /> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {comControles ? (
          <>
            <AlertsBell />
            <UserMenu />
          </>
        ) : null}
        <AvisoDePropostaEmDestaque />
      </div>
    </header>
  );
}
