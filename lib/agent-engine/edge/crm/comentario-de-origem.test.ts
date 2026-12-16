/**
 * Agente de comentários, seção 5.8 (PR 6): o agente de atendimento que assume a
 * conversa aberta pela resposta privada a um comentário lê o comentário de
 * origem — lido de `social_comments` na hora (nunca copiado para o metadata da
 * mensagem, que sobrevive à anonimização), em UMA consulta, filtrada pela
 * organização, e sem derrubar o turno quando a leitura falha.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));

import {
  comOrigemDoComentario,
  resolverComentariosDeOrigem,
  TETO_DO_COMENTARIO_DE_ORIGEM,
} from './get-lead-context';

const ORG = 'org-1';
const COM = 'cccccccc-0000-4000-8000-000000000001';

type Linha = Parameters<typeof resolverComentariosDeOrigem>[2][number];
const privada = (extra: Record<string, unknown> = {}): Linha =>
  ({
    direction: 'outbound',
    body: 'Oi! O kit custa R$ 189.',
    metadata: { origem: 'resposta_privada_de_comentario', social_comment_id: COM },
    ...extra,
  }) as unknown as Linha;

function banco(linhas: Array<{ id: string; text: string | null }> | Error) {
  const query = vi.fn(async () => {
    if (linhas instanceof Error) throw linhas;
    return { rows: linhas };
  });
  return { query } as unknown as Parameters<typeof resolverComentariosDeOrigem>[0] & { query: typeof query };
}

describe('comentário de origem da resposta privada', () => {
  it('⭐ preenche a origem com UMA consulta filtrada pela organização, e o corpo vira nota + resposta', async () => {
    const db = banco([{ id: COM, text: '  quanto custa o kit?  ' }]);
    const h = [privada(), privada()];
    await resolverComentariosDeOrigem(db, ORG, h);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query).toHaveBeenCalledWith(expect.stringContaining('organization_id = $1'), [ORG, [COM]]);
    expect(h.map((m) => m.comentarioDeOrigem)).toEqual(['quanto custa o kit?', 'quanto custa o kit?']);
    expect(comOrigemDoComentario('Oi! O kit custa R$ 189.', h[0]!.comentarioDeOrigem)).toBe(
      '[Esta conversa começou por um comentário público da pessoa: "quanto custa o kit?". A mensagem abaixo foi a resposta privada a ele.]\nOi! O kit custa R$ 189.',
    );
  });

  it('histórico sem resposta a comentário não consulta nada', async () => {
    const db = banco([]);
    const h = [privada({ direction: 'inbound' }), privada({ metadata: {} }), privada({ metadata: { origem: 'resposta_privada_de_comentario', social_comment_id: "x' or 1=1" } })];
    await resolverComentariosDeOrigem(db, ORG, h);
    expect(db.query).not.toHaveBeenCalled();
    expect(comOrigemDoComentario('oi', undefined)).toBe('oi');
  });

  it('comentário longo é cortado no teto', async () => {
    const h = [privada()];
    await resolverComentariosDeOrigem(banco([{ id: COM, text: 'a'.repeat(900) }]), ORG, h);
    expect(h[0]!.comentarioDeOrigem).toHaveLength(TETO_DO_COMENTARIO_DE_ORIGEM);
  });

  it('falha de leitura: o histórico segue sem a origem, o turno não cai', async () => {
    const h = [privada()];
    await expect(resolverComentariosDeOrigem(banco(new Error('timeout')), ORG, h)).resolves.toBeUndefined();
    expect(h[0]!.comentarioDeOrigem).toBeUndefined();
  });
});
