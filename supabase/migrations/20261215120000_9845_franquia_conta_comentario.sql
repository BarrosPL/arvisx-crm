-- manifest: **Franquia de conversas conta o comentário respondido pelo agente de comentários (P15, PR 6 da spec do agente de comentários).** `decisoes_de_comentario` ganha `conta_na_franquia_em` (nula por padrão), carimbada quando uma resposta pública ou privada do agente SAIU de verdade (não simulada), pela aprovação da fila ou pelo "Responder sozinho". `fn_ia_do_plano` soma às conversas as decisões carimbadas no ciclo cujo turno foi pago pela chave da plataforma. Nenhuma linha muda ao aplicar; sem decisão carimbada, o número de conversas é o de antes. Gate: `tests/invariants/franquia-conta-comentario.test.ts`.
--
-- 9845 — `franquia_conta_comentario` (PR 6 da spec
-- `docs/arvisx/specs/agente-de-comentarios.md`, "Responder sozinho e as ações").
--
-- Faixa 98xx, a do fork (ArvisX CRM). A 9844 é a maior da `main` em 15/12/2026.
--
-- ═══ Por quê ═══
--
-- A franquia conta "contato distinto atendido por um agente" lendo `llm_calls`,
-- e o comentário não tem contato. A unidade decidida (P15, `franquia.ts`): um
-- comentário com resposta EXECUTADA conta uma conversa. O ponto em que a
-- resposta sai (`lib/comentarios/agentes/execucao.ts`) carimba a decisão; a
-- função lê o carimbo. Uma coluna, e não um `purpose` novo em `llm_calls`, porque
-- o custo do turno nasce ANTES de a resposta sair (e pode nunca sair).
--
-- Idempotente: `add column if not exists`, `create index if not exists`,
-- `create or replace`.

alter table public.decisoes_de_comentario
  add column if not exists conta_na_franquia_em timestamptz;

comment on column public.decisoes_de_comentario.conta_na_franquia_em is
  'Quando a resposta pública ou privada desta decisão saiu de verdade (não simulada) — conta uma conversa na franquia do plano (P15). Nula: não conta. Quem carimba é lib/comentarios/agentes/execucao.ts.';

create index if not exists decisoes_de_comentario_franquia_idx
  on public.decisoes_de_comentario (organization_id, conta_na_franquia_em)
  where conta_na_franquia_em is not null;

-- O uso de IA do plano (`fn_ia_do_plano`, migration 9825), agora com o
-- comentário respondido pelo agente de comentários na franquia (P15): cada
-- decisão com `conta_na_franquia_em` dentro do ciclo, cujo turno foi pago pela
-- chave da plataforma, soma UMA conversa. Resposta simulada, sugestão, ocultar,
-- passar para a equipe e criar negócio não marcam a coluna (régua em
-- `lib/comentarios/agentes/motor/franquia.ts`). O resto da função é a 9825.
create or replace function public.fn_ia_do_plano(p_org uuid)
returns table (
  com_assinatura boolean,
  teto integer,
  franquia integer,
  ciclo_inicio timestamptz,
  ciclo_fim timestamptz,
  pelo_periodo_pago boolean,
  gasto numeric,
  conversas integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_teto integer;
  v_franquia integer;
  v_inicio timestamptz;
  v_fim timestamptz;
  v_pago boolean;
  v_gasto numeric;
  v_conversas integer;
  v_comentarios integer;
begin
  if public.fn_cobranca_ligada() then
    select p.teto_ia_usd_cents, p.franquia_conversas_ia
      into v_teto, v_franquia
      from public.cobranca_assinaturas a
      join public.cobranca_planos p on p.id = a.plano_id
     where a.organization_id = p_org;
  end if;
  if not found then
    return query select false, null::integer, null::integer, null::timestamptz, null::timestamptz,
                        null::boolean, null::numeric, null::integer;
    return;
  end if;

  select c.inicio, c.fim, c.pelo_periodo_pago into v_inicio, v_fim, v_pago
    from public.fn_ciclo_de_ia(p_org) c;

  select coalesce(sum(l.cost_cents), 0)::numeric,
         count(distinct l.contact_id) filter (
           where l.status = 'ok'
             and l.contact_id is not null
             and l.purpose in ('agent_turn', 'followup_turn', 'bot_respond', 'automation_ai_message')
         )::integer
    into v_gasto, v_conversas
    from public.llm_calls l
   where l.organization_id = p_org
     and l.origem_da_chave = 'plataforma'
     and l.created_at >= v_inicio
     and l.created_at < v_fim;

  select count(*)::integer
    into v_comentarios
    from public.decisoes_de_comentario d
    join public.llm_calls l on l.id = d.llm_call_id and l.organization_id = d.organization_id
   where d.organization_id = p_org
     and d.conta_na_franquia_em >= v_inicio
     and d.conta_na_franquia_em < v_fim
     and l.origem_da_chave = 'plataforma';

  return query select true, v_teto, v_franquia, v_inicio, v_fim, v_pago, v_gasto,
                      v_conversas + coalesce(v_comentarios, 0);
end;
$$;

revoke execute on function public.fn_ia_do_plano(uuid) from public, anon, authenticated;
grant  execute on function public.fn_ia_do_plano(uuid) to service_role;
