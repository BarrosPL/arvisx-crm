-- manifest: **A conversa mostra o responsável do NEGÓCIO aberto do contato, sem atribuir.** Campo calculado `responsaveis_do_negocio(conversations)` (uuid[], `security invoker`: a RLS de `crm_leads` decide o que cada um enxerga) com os donos humanos dos negócios abertos do contato, do mais recente para o mais antigo; o Inbox o exibe quando a conversa não tem atendente. "Minhas" passa a contar também a conversa SEM atendente, viva, do cliente cujo negócio aberto é meu (`fn_inbox_contagens` redefinida, só o predicado `minha` muda). Visibilidade: UMA disjunção nova em `conversations_select` — o dono do negócio aberto lê a conversa SEM atendente do contato dele (helper `fn_contatos_dos_meus_negocios()`, `stable security definer`, avaliado uma vez por consulta). Nada grava `assigned_to_user_id`/`assignee_kind`/`status`/`bot_silenced_until`: a IA nativa e os agentes externos continuam respondendo como hoje.
--
-- ─── O defeito ───────────────────────────────────────────────────────────────
--
-- Em operação de pós-venda com agente de IA (nativo ou externo, por webhook e
-- API), a conversa fica SEM atendente de propósito: atribuí-la grava
-- `assignee_kind = 'user'`, o gate de elegibilidade veta a IA
-- (`conversa_de_humano`) e o "Assumir" grava `bot_silenced_until = 'infinity'`.
-- O dono do cliente existe — é o responsável do NEGÓCIO (`crm_leads.owner_user_id`),
-- o mesmo do card no funil —, mas a conversa não sabe disso:
--
--   · no Inbox ela aparece "sem responsável";
--   · "Minhas" do dono do negócio não a lista;
--   · em `visibility_mode = 'own'`/`'own_and_sector'` o atendente dono do
--     negócio nem a enxerga, se o setor da conversa não for o dele (ou se ela
--     não tiver setor, o caso comum de canal sem fila).
--
-- Medido numa instalação real (canal de pós-venda, 364 conversas, 15/12/2026):
-- 308 têm contato com negócio aberto e dono humano; 17 têm atendente (as que
-- alguém assumiu à mão); 311 não têm `sector_id`.
--
-- ─── O desenho: o responsável é DERIVADO, não gravado ───────────────────────
--
-- A conversa não ganha coluna nova. O responsável sai do negócio aberto do
-- contato na hora da leitura, então não há sincronia a manter (troca de dono,
-- negócio ganho/perdido, negócio novo) nem carga inicial: o que o funil diz é o
-- que a conversa mostra.
--
--   (A) `responsaveis_do_negocio(c conversations) → uuid[]` — campo calculado
--       do PostgREST. `security invoker` de propósito: dentro dele a RLS de
--       `crm_leads` vale, então ele devolve só os donos dos negócios que QUEM
--       PERGUNTA já pode ver (o atendente em modo restrito vê, no mínimo, o
--       próprio nome — é o que "Minhas" precisa). Chamado como RPC com uma
--       linha forjada, não revela nada que a RLS de `crm_leads` não revele.
--       Negócio aberto = `status = 'open'`; dono = `owner_user_id` (pessoa;
--       negócio com agente de IA como dono não entra). Vários negócios abertos
--       com donos diferentes: todos, do negócio mexido por último para o
--       primeiro.
--
--   (B) "Minhas" (`fn_inbox_contagens.minha`): mais um termo, só para a
--       conversa SEM atendente e fora dos status terminais. Conversa com
--       atendente continua sendo de quem atende — o dono do negócio não a vê em
--       Minhas por cima de um colega. A lista (`assigned_to=me`) aplica a mesma
--       regra no PostgREST, com o mesmo campo calculado.
--
--   (C) Visibilidade: UMA disjunção nova em `conversations_select`, aditiva. As
--       seis cláusulas de hoje (plataforma, org-wide, dono, fila sem dono,
--       participante, setor) seguem byte a byte. A nova vale só para conversa
--       SEM atendente cujo contato tem negócio aberto do chamador — em
--       `own_and_unassigned`/`all` isso já era visível (zero mudança); em
--       `own`/`own_and_sector` é exatamente a conversa do cliente dele que hoje
--       some. Conversa com um colega continua fora (não amplia a leitura da
--       conversa de outra pessoa) e contato pessoal continua fora.
--       `fn_contatos_dos_meus_negocios()` é sem correlação com a linha: o
--       planejador a resolve uma vez (initplan/hashed subplan), como
--       `fn_conversation_sector_scope` (9214). `plpgsql` pelo mesmo motivo da
--       9214 (no baseline a função entra antes da VARREDURA anon).
--
-- ─── O que NÃO muda (de propósito) ──────────────────────────────────────────
--
--   · `fn_conversation_assign`, o "Assumir", a Fila (`comando_da_conversa`), o
--     gate da IA, o silêncio e os eventos de atribuição: nada aqui grava dono de
--     conversa. A Fila continua perguntando quem MANDA; o responsável do negócio
--     não manda, acompanha.
--   · `fn_can_view_conversation` (régua das tabelas filhas: notas internas,
--     rascunhos, eventos de atribuição) não muda: quem lê a conversa pelo
--     negócio lê a conversa e as mensagens, não as notas internas — o mesmo
--     recorte do participante e do setor (9016/9214). Escrita idem.
--   · Notificação: nenhuma nova.

-- ─── (A) o campo calculado ───────────────────────────────────────────────────
create or replace function public.responsaveis_do_negocio(c public.conversations)
returns uuid[]
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(array_agg(d.owner_user_id order by d.ultimo desc, d.owner_user_id), '{}'::uuid[])
    from (
      select l.owner_user_id, max(l.updated_at) as ultimo
        from public.crm_leads l
       where l.organization_id = c.organization_id
         and l.contact_id = c.contact_id
         and l.status = 'open'
         and l.owner_user_id is not null
       group by l.owner_user_id
    ) d;
$$;

comment on function public.responsaveis_do_negocio(public.conversations) is
  'Campo calculado (migration 9846): donos humanos dos negócios ABERTOS do contato da conversa, do negócio mexido por último para o primeiro. SECURITY INVOKER: a RLS de crm_leads decide o que cada um enxerga. Exibido no Inbox quando a conversa não tem atendente e lido por Minhas; não atribui nada nem cala a IA.';

revoke execute on function public.responsaveis_do_negocio(public.conversations) from public, anon;
grant execute on function public.responsaveis_do_negocio(public.conversations) to authenticated, service_role;

-- ─── (C) o helper da visibilidade ────────────────────────────────────────────
create or replace function public.fn_contatos_dos_meus_negocios()
returns table (organization_id uuid, contact_id uuid)
language plpgsql stable security definer
set search_path = public
as $$
begin
  return query
    select distinct l.organization_id, l.contact_id
      from public.crm_leads l
     where l.owner_user_id = auth.uid()
       and l.status = 'open'
       and l.contact_id is not null
       and public.fn_user_role_in_org(l.organization_id) is not null;
end;
$$;

revoke all on function public.fn_contatos_dos_meus_negocios() from public, anon;
grant execute on function public.fn_contatos_dos_meus_negocios() to authenticated, service_role;

comment on function public.fn_contatos_dos_meus_negocios() is
  'Contatos com negócio ABERTO do chamador (owner_user_id = auth.uid()), por organização em que ele é membro (migration 9846). Lida por conversations_select para a conversa SEM atendente; não concede leitura de nada por si.';

-- ─── (B) Minhas conta a conversa sem atendente do negócio que é meu ──────────
-- Corpo idêntico ao da 9672; só o predicado `minha` ganha o terceiro termo.
create or replace function public.fn_inbox_contagens(
  p_org uuid,
  p_canal uuid default null,
  p_setor uuid default null,
  p_atendente uuid default null,
  p_so_nao_lidas boolean default false,
  p_usuario uuid default null,
  p_participadas uuid[] default '{}',
  p_comandos text[] default '{}',
  p_prefiltro boolean default true,
  p_encerrados text[] default '{closed,archived,resolved}',
  p_terminais text[] default '{closed,archived}',
  p_desativados uuid[] default '{}',
  p_pessoais uuid[] default '{}',
  p_pessoais_visiveis uuid[] default '{}',
  p_setores uuid[] default '{}',
  p_teto integer default 100
) returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
with base as materialized (
  select
    c.status,
    c.assigned_to_user_id,
    c.sector_id,
    coalesce(c.contact_id = any(p_pessoais_visiveis), false) as pessoal_proprio,
    coalesce(c.contact_id = any(p_pessoais), false) as pessoal_excluida,
    -- O pré-filtro do comando (#4325, item 1): condição NECESSÁRIA de
    -- `aguardando`/`automatico`, não a decisão. Quem decide é a função.
    (not p_prefiltro
      or (c.assigned_to_user_id is null and not (c.status = any(p_encerrados)))) as pref_ok,
    (p_atendente is null or c.assigned_to_user_id = p_atendente) as do_atendente,
    -- O filtro de fila da TELA não entra no mapa por fila: cada setor é contado
    -- com o seu próprio id, e manter o da URL pediria `sector_id = A AND = B`.
    (p_setor is null or c.sector_id = p_setor) as do_setor,
    case
      when (not p_prefiltro
            or (c.assigned_to_user_id is null and not (c.status = any(p_encerrados))))
        then public.comando_da_conversa(c)
    end as comando,
    (p_usuario is not null and c.assigned_to_user_id = p_usuario)
      or c.id = any(p_participadas)
      -- 9846: a conversa SEM atendente, ainda viva, do cliente cujo negócio
      -- aberto é meu. O CASE curto-circuita: o campo calculado só roda na linha
      -- sem dono e fora dos terminais (a mesma lista que a contagem de Minhas usa).
      or case
           when p_usuario is not null
                and c.assigned_to_user_id is null
                and not (c.status = any(p_terminais))
             then coalesce(p_usuario = any(public.responsaveis_do_negocio(c)), false)
           else false
         end as minha
  from public.conversations c
  where c.organization_id = p_org
    and (p_canal is null or c.channel_session_id = p_canal)
    and (not p_so_nao_lidas or c.unread_count_for_assignee > 0)
    and (coalesce(array_length(p_desativados, 1), 0) = 0
         or not (c.channel_session_id = any(p_desativados)))
    -- O pessoal do PRÓPRIO usuário entra para ser contado na aba "Pessoal" e sai
    -- de todas as outras por `pessoal_excluida`; o pessoal de outra pessoa não
    -- entra de jeito nenhum. É a mesma exclusão da rota, com o mesmo `not in`.
    and (coalesce(array_length(p_pessoais, 1), 0) = 0
         or not coalesce(c.contact_id = any(p_pessoais), false)
         or coalesce(c.contact_id = any(p_pessoais_visiveis), false))
), agregado as (
  select
    grouping(b.sector_id) = 1 as total,
    b.sector_id,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente and b.pref_ok
                       and b.comando = any(p_comandos)) as n_fila,
    -- O mapa por fila não herda o setor da URL (o `semOFiltroDaTela` de antes).
    count(*) filter (where not b.pessoal_excluida and b.do_atendente and b.pref_ok
                       and b.comando = any(p_comandos)) as n_fila_mapa,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente and b.pref_ok
                       and b.comando = 'automatico') as n_automatico,
    -- "Minhas" IGNORA o atendente escolhido pelo gerente: a lista da aba pede
    -- `assigned_to=me`, que vence a escolha (mesma regra de antes).
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.minha
                       and not (b.status = any(p_terminais))) as n_mine,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status <> 'archived') as n_all,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status = 'closed') as n_closed,
    count(*) filter (where not b.pessoal_excluida and b.do_setor and b.do_atendente
                       and b.status = 'archived') as n_archived,
    count(*) filter (where b.pessoal_proprio and b.do_setor and b.do_atendente) as n_pessoal
  from base b
  group by grouping sets ((), (b.sector_id))
), totais as (
  select
    coalesce(max(n_fila) filter (where total), 0) as n_fila,
    coalesce(max(n_automatico) filter (where total), 0) as n_automatico,
    coalesce(max(n_mine) filter (where total), 0) as n_mine,
    coalesce(max(n_all) filter (where total), 0) as n_all,
    coalesce(max(n_closed) filter (where total), 0) as n_closed,
    coalesce(max(n_archived) filter (where total), 0) as n_archived,
    coalesce(max(n_pessoal) filter (where total), 0) as n_pessoal,
    -- O grupo com `sector_id is null` é o das conversas sem fila: não é uma fila.
    coalesce(jsonb_object_agg(sector_id, n_fila_mapa)
               filter (where not total and sector_id is not null), '{}'::jsonb) as mapa
  from agregado
)
select jsonb_build_object(
  'fila', t.n_fila,
  'automatico', t.n_automatico,
  'mine', t.n_mine,
  'all', t.n_all,
  'closed', least(t.n_closed, greatest(p_teto - 1, 0)),
  'closed_truncada', t.n_closed >= p_teto,
  'archived', least(t.n_archived, greatest(p_teto - 1, 0)),
  'archived_truncada', t.n_archived >= p_teto,
  'pessoal', t.n_pessoal,
  -- Toda fila da organização aparece, inclusive com zero: o seletor mostra o
  -- número ao lado do nome, e chave ausente viraria `undefined` na tela.
  'por_fila', coalesce(pf.por_fila, '{}'::jsonb)
)
from totais t
cross join lateral (
  select jsonb_object_agg(s, coalesce((t.mapa ->> s::text)::int, 0)) as por_fila
  from unnest(p_setores) as s
) pf;
$$;

comment on function public.fn_inbox_contagens(
  uuid, uuid, uuid, uuid, boolean, uuid, uuid[], text[], boolean, text[], text[],
  uuid[], uuid[], uuid[], uuid[], integer
) is
  'As contagens das abas do Inbox numa varredura só (#4325): fila, automático, minhas, todas, fechadas e arquivadas — mais o pessoal e o mapa por fila. SECURITY INVOKER de propósito: a RLS de conversations continua valendo, e um agent em modo own* recebe o próprio escopo. As réguas (pessoal, canais desativados, pré-filtro do comando e marcador) continuam no TypeScript; a função recebe o resultado delas por parâmetro. Não é usada quando há etiqueta escolhida — ali a rota segue no caminho antigo, para não duplicar a régua do marcador em SQL.';

revoke execute on function public.fn_inbox_contagens(
  uuid, uuid, uuid, uuid, boolean, uuid, uuid[], text[], boolean, text[], text[],
  uuid[], uuid[], uuid[], uuid[], integer
) from public, anon;
grant execute on function public.fn_inbox_contagens(
  uuid, uuid, uuid, uuid, boolean, uuid, uuid[], text[], boolean, text[], text[],
  uuid[], uuid[], uuid[], uuid[], integer
) to authenticated, service_role;

-- ─── (C) a disjunção na policy ───────────────────────────────────────────────
-- `alter policy` (um comando só, atômico), sobre o texto vigente da 9517, com a
-- sétima cláusula no fim. `(select auth.uid())` fica onde estava (9517).
alter policy conversations_select on public.conversations
  using ((( SELECT public.fn_is_platform_admin() AS fn_is_platform_admin) OR (organization_id IN ( SELECT s.organization_id
   FROM public.fn_conversation_scope() s(organization_id, org_wide_read, sees_unassigned)
  WHERE s.org_wide_read)) OR ((assigned_to_user_id = (select auth.uid())) AND (organization_id IN ( SELECT s.organization_id
   FROM public.fn_conversation_scope() s(organization_id, org_wide_read, sees_unassigned)))) OR ((assigned_to_user_id IS NULL) AND (organization_id IN ( SELECT s.organization_id
   FROM public.fn_conversation_scope() s(organization_id, org_wide_read, sees_unassigned)
  WHERE s.sees_unassigned))) OR (EXISTS ( SELECT 1
   FROM public.conversation_participants cp
  WHERE ((cp.conversation_id = conversations.id) AND (cp.organization_id = conversations.organization_id) AND (cp.user_id = (select auth.uid())) AND (cp.left_at IS NULL) AND (NOT (EXISTS ( SELECT 1
           FROM public.contacts pc
          WHERE ((pc.id = conversations.contact_id) AND (pc.organization_id = conversations.organization_id) AND pc.is_personal))))))) OR ((sector_id IS NOT NULL) AND ((organization_id, sector_id) IN ( SELECT s.organization_id,
    s.sector_id
   FROM public.fn_conversation_sector_scope() s(organization_id, sector_id))) AND (NOT (EXISTS ( SELECT 1
   FROM public.contacts pc
  WHERE ((pc.id = conversations.contact_id) AND (pc.organization_id = conversations.organization_id) AND pc.is_personal))))) OR ((assigned_to_user_id IS NULL) AND ((organization_id, contact_id) IN ( SELECT m.organization_id,
    m.contact_id
   FROM public.fn_contatos_dos_meus_negocios() m(organization_id, contact_id))) AND (NOT (EXISTS ( SELECT 1
   FROM public.contacts pc
  WHERE ((pc.id = conversations.contact_id) AND (pc.organization_id = conversations.organization_id) AND pc.is_personal)))))));

notify pgrst, 'reload schema';
