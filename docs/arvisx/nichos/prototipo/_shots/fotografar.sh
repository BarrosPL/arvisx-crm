#!/bin/sh
# Fotografa as telas em claro e escuro (Chrome headless, 1440x900).
cd "$(dirname "$0")/.."
B="file:///$(pwd -W 2>/dev/null || pwd)/index.html"
CH="/c/Program Files/Google/Chrome/Application/chrome.exe"
foto() { "$CH" --headless=new --disable-gpu --hide-scrollbars --virtual-time-budget=4000 --screenshot="$(pwd -W)/_shots/$1.png" --window-size=1440,900 "$B$2" 2>/dev/null; }
for t in claro escuro; do
  # Entradas
  foto "e1-primeiros-passos-$t" "?tema=$t#/primeiros-passos"
  foto "e2-vix-implantacao-$t" "?tema=$t#/vix/implantacao"
  foto "e3-empresa-modelos-$t" "?tema=$t#/modelos"
  foto "e4-atualizar-$t" "?tema=$t&modal=atualizar#/modelos"
  # (a) escolher
  foto "a2-detalhe-$t" "?tema=$t#/modelos/imigracao"
  foto "a3-advocacia-portugal-$t" "?tema=$t#/modelos/advocacia"
  # (b) instalar com o Vix
  foto "b1-instalar-comigo-$t" "?tema=$t#/modelos/imigracao/instalar"
  foto "b2-instalar-pramim-$t" "?tema=$t&modo=pramim#/modelos/imigracao/instalar"
  foto "b3-conflito-$t" "?tema=$t&modal=conflito#/modelos/imigracao/instalar"
  # (c) o que foi instalado
  foto "c1-instalado-$t" "?tema=$t#/modelos/imigracao/instalado"
  foto "c2-desfazer-tudo-$t" "?tema=$t&modal=desfazer-tudo#/modelos/imigracao/instalado"
done
