---
impacto: nada_mudou
secao: corrigido
titulo: Trocar o telefone principal por um número que já é extra da ficha funciona
---

Pedir pela API que um telefone extra da ficha vire o principal (por exemplo, um
número de São Tomé, +239 com 7 dígitos) agora faz a troca, como o botão
"Tornar principal": o principal antigo fica como extra. Antes a resposta era um
erro interno e nada era gravado. Quando o número é de outra ficha, a resposta é
409 com o contato que já tem o número, nunca erro interno.
