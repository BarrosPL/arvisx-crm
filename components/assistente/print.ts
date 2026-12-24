"use client";

/**
 * "Mandar um print" (rodapé do HUD, desenho aprovado `analise-vix/vix-hud`): a
 * imagem que a pessoa escolhe ou cola vai ao Vix junto da próxima pergunta.
 *
 * O painel reduz a imagem antes de mandar (lado maior de 1600 px, JPEG): um
 * print de tela grande passaria do teto do servidor e gastaria tokens à toa.
 * A imagem não é gravada em lugar nenhum; só acompanha aquele turno.
 */
export interface PrintDoVix {
  tipo: "image/jpeg";
  base64: string;
  /** Endereço local (`data:`) para a miniatura no campo. */
  previa: string;
}

const LADO_MAXIMO = 1600;
const QUALIDADE = 0.82;
/** Acima disto (bytes do arquivo original) nem tenta: não é um print. */
const ARQUIVO_MAXIMO = 15 * 1024 * 1024;

export function ehImagem(arquivo: { type: string; size: number }): boolean {
  return /^image\/(png|jpeg|webp|gif|bmp)$/.test(arquivo.type) && arquivo.size > 0 && arquivo.size <= ARQUIVO_MAXIMO;
}

/** A escala que cabe a imagem em `LADO_MAXIMO` sem aumentá-la. */
export function escalaDoPrint(largura: number, altura: number): number {
  const maior = Math.max(largura, altura);
  return maior > LADO_MAXIMO ? LADO_MAXIMO / maior : 1;
}

function lerComoUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(leitor.error ?? new Error("leitura"));
    leitor.readAsDataURL(arquivo);
  });
}

function carregar(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("imagem"));
    img.src = url;
  });
}

export async function prepararPrint(arquivo: Blob): Promise<PrintDoVix> {
  const img = await carregar(await lerComoUrl(arquivo));
  const escala = escalaDoPrint(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  // Fundo branco: PNG transparente vira JPEG sem fundo preto.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const previa = canvas.toDataURL("image/jpeg", QUALIDADE);
  return { tipo: "image/jpeg", base64: previa.slice(previa.indexOf(",") + 1), previa };
}
