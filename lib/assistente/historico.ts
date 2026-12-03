/**
 * O histórico como o modelo o recebe.
 *
 * A resposta automática a um cartão concluído não tem fala da pessoa antes
 * dela, e o histórico passa a ter duas falas seguidas do assistente. Falas
 * seguidas do mesmo autor viram uma só: nem todo provedor aceita papéis
 * repetidos em fila.
 */
export interface FalaDoHistorico {
  autor: "usuario" | "assistente";
  corpo: string;
}

export interface MensagemDoModelo {
  role: "user" | "assistant";
  content: string;
}

export function paraMensagensDoModelo(historico: FalaDoHistorico[]): MensagemDoModelo[] {
  const saida: MensagemDoModelo[] = [];
  for (const fala of historico) {
    const role = fala.autor === "usuario" ? "user" : "assistant";
    const ultima = saida[saida.length - 1];
    if (ultima && ultima.role === role) ultima.content = `${ultima.content}\n\n${fala.corpo}`;
    else saida.push({ role, content: fala.corpo });
  }
  return saida;
}
