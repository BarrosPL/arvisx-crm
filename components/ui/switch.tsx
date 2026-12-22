"use client"

import * as React from "react"
import * as SwitchPrimitives from "@radix-ui/react-switch"

import { cn } from "@/lib/utils"

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      // Protótipo `.switch__track`: trilho 40x24 com borda de 1 px (desligado em
      // `surface-3` com a borda de controle, 3:1; ligado em `success`), bolinha
      // branca de 18 px a 2 px da borda, que anda 16 px.
      //
      // Desabilitado SEM opacidade no trilho inteiro: a 45% o desligado sumia no
      // fundo cinza (achado da inbox, "Ofertas"). O desligado mantém a borda de
      // controle (3:1); o ligado clareia só o verde.
      //
      // O `::before` é a área de toque: com ponteiro grosso ela passa dos 24 px
      // desenhados a 44. Ele se ancora na caixa de PADDING (h-6 menos a borda de
      // 1 px = 22 px), e `-inset-[11px]` soma 11 de cada lado: 22 + 22 = 44.
      // `pointer-coarse:my-2.5` dá a cada interruptor 44 px de passo vertical: numa
      // pilha densa o `::before` do de baixo, pintado depois, cobria a borda do de
      // cima e roubava o toque. Com 10 px em cima e embaixo as áreas encostam sem
      // se sobrepor. Com mouse nada muda. Padrão de `components/contacts/ContactsTable.tsx`.
      "peer relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border px-[2px] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:data-[state=checked]:border-success/55 disabled:data-[state=checked]:bg-success/55 disabled:data-[state=unchecked]:bg-surface-elevated data-[state=checked]:border-success data-[state=checked]:bg-success data-[state=unchecked]:border-border-control data-[state=unchecked]:bg-surface-3 pointer-coarse:before:absolute pointer-coarse:before:-inset-[11px] pointer-coarse:before:content-[''] pointer-coarse:my-2.5",
      className
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block size-[18px] rounded-full bg-white shadow-xs ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0"
      )}
    />
  </SwitchPrimitives.Root>
))
Switch.displayName = SwitchPrimitives.Root.displayName

export { Switch }
