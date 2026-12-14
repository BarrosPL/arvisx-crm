-- manifest: **Comentários da página do Facebook: o que a rede diz depois e a anonimização.** `social_comments` ganha `author_name` (o nome de quem comentou: o Facebook manda o nome, não um nome de usuário), `removido_na_rede_em` e `oculto_na_rede_em` (o comentário foi apagado ou ocultado NA REDE, por quem quer que seja). `fn_redigir_comentarios_ao_anonimizar` passa a achar também os comentários do Facebook pela identidade social (`facebook:<página>:<pessoa>`), a apagar o nome e a redigir os textos das decisões do agente de comentários desses comentários. Nenhuma linha muda ao aplicar; o efeito é no próximo comentário recebido e na próxima anonimização.
--
-- 9842 — comentários da página do Facebook (PR 2 da spec
-- `docs/arvisx/specs/agente-de-comentarios.md`).
--
-- Faixa 98xx, a do fork (ArvisX CRM). A 9841 é a maior da `main` em 14/12/2026;
-- os buracos 9821–9823, 9826–9829 e 9833–9835 estão reservados por PRs
-- anteriores e não são reaproveitados.
--
-- ═══ Por quê ═══
--
-- O webhook da página (`object: "page"`, campo `feed`) passa a entregar os
-- comentários das publicações da página. Três coisas que o Instagram não pedia:
--
-- 1. QUEM comentou chega como `from { id, name }`: o nome, e não um nome de
--    usuário. Guardar o nome em `author_username` faria a tela mostrar
--    "@Maria Souza" e confundiria a barreira contra o CRM responder a si mesmo
--    (que compara nome de usuário). Coluna própria, `author_name`.
--
-- 2. O webhook também avisa quando o comentário é APAGADO (`verb: remove`) ou
--    OCULTADO/REEXIBIDO (`hide`/`unhide`) na rede — por quem comentou, pela
--    página no celular ou pelo próprio CRM. São fatos da rede, diferentes de
--    `hidden` (a ocultação pedida pelo CRM, com quem pediu e se foi simulada):
--      * `removido_na_rede_em`: a rede disse que o comentário não existe mais.
--        A linha fica (registro de operação); a resposta pública é recusada.
--      * `oculto_na_rede_em`: a rede disse que o comentário está oculto; volta
--        a nulo quando a rede disser que foi reexibido.
--    Em qualquer dos dois, a decisão do agente que esperava aprovação vira
--    `invalidada` (código: `lib/channels/meta-social/comentarios.ts`).
--
-- 3. LGPD. A anonimização (9812/9816) acha a pessoa também pela identidade
--    social do contato, mas só olhava `instagram:`. Quem escreveu à página
--    pelo Messenger tem `facebook:<página>:<id>`; a comparação agora usa a
--    REDE do comentário (`social_comments.rede`, 9841) no lugar do prefixo fixo.
--    O nome (`author_name`) é apagado junto com o resto, e as decisões do
--    agente de comentários (`decisoes_de_comentario`, 9841) desses comentários
--    perdem os textos (resposta pública, privada e motivo) — eles podem citar a
--    pessoa.
--
--    O `from.id` do comentário do Facebook pode não ser o mesmo id das
--    mensagens (A CONFIRMAR com conta real). Como na 9816, para redigir a
--    coincidência basta: errar para mais apaga o texto de um comentário; errar
--    para menos mantém dado de quem pediu para sair.
--
-- ═══ Reversão ═══
--
--   alter table public.social_comments drop column if exists author_name,
--     drop column if exists removido_na_rede_em, drop column if exists oculto_na_rede_em;
--   e reaplicar o corpo da função que está na migration 9816.

-- ── 1. social_comments: nome, apagado e oculto na rede ─────────────────────
alter table public.social_comments
  add column if not exists author_name text,
  add column if not exists removido_na_rede_em timestamptz,
  add column if not exists oculto_na_rede_em timestamptz;

comment on column public.social_comments.author_name is
  'O nome de quem comentou, como a rede o manda (Facebook: from.name). O Instagram manda o nome de usuário, que fica em author_username. Apagado na anonimização. Migration 9842.';
comment on column public.social_comments.removido_na_rede_em is
  'Quando a rede avisou que o comentário foi apagado (webhook da página, verb remove). Nulo = não se sabe de remoção. Migration 9842.';
comment on column public.social_comments.oculto_na_rede_em is
  'Quando a rede avisou que o comentário está oculto (verb hide), por quem quer que seja; volta a nulo no unhide. Diferente de hidden, que é a ocultação pedida pelo CRM. Migration 9842.';

-- ── 2. a anonimização alcança o Facebook, o nome e as decisões ─────────────
create or replace function public.fn_redigir_comentarios_ao_anonimizar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_identidades text[];
begin
  -- As identidades sociais da pessoa: a do contato (antes e depois da virada)
  -- e as dos contatos unidos a ele. Interessam as das redes que têm comentário.
  select coalesce(array_agg(distinct i.identidade), '{}'::text[])
    into v_identidades
    from (
      select old.social_identity as identidade
      union all
      select new.social_identity
      union all
      select c.social_identity
        from public.contacts c
       where c.organization_id = new.organization_id
         and c.is_merged_into = new.id
    ) i
   where i.identidade like 'instagram:%' or i.identidade like 'facebook:%';

  with redigidos as (
    update public.social_comments sc
       set text = case when sc.text is null then null else '(anonimizado)' end,
           author_id = null,
           author_username = null,
           author_name = null,
           ignore_reason = null,
           public_reply = case
             when sc.public_reply is null then null
             else sc.public_reply || jsonb_build_object('texto', '(anonimizado)')
           end,
           private_reply = case
             when sc.private_reply is null then null
             else sc.private_reply || jsonb_build_object('texto', '(anonimizado)')
           end,
           hidden = case
             when sc.hidden is null then null
             else jsonb_build_object(
               'quando', sc.hidden -> 'quando',
               'quem', sc.hidden -> 'quem',
               'simulada', sc.hidden -> 'simulada'
             )
           end
     where sc.organization_id = new.organization_id
       and (
         sc.contact_id = new.id
         or sc.author_id in (
           select s.author_id
             from public.social_comments s
            where s.organization_id = new.organization_id
              and s.contact_id = new.id
              and s.author_id is not null
         )
         or (
           sc.author_id is not null
           and cardinality(v_identidades) > 0
           and exists (
             select 1
               from public.channel_sessions cs
              where cs.id = sc.channel_session_id
                and cs.organization_id = new.organization_id
                and cs.meta_social_account_id is not null
                and (sc.rede || ':' || cs.meta_social_account_id || ':' || sc.author_id) = any (v_identidades)
           )
         )
       )
    returning sc.id
  )
  update public.decisoes_de_comentario d
     set texto_publico = case when d.texto_publico is null then null else '(anonimizado)' end,
         texto_privado = case when d.texto_privado is null then null else '(anonimizado)' end,
         motivo = case when d.motivo is null then null else '(anonimizado)' end
   where d.organization_id = new.organization_id
     and d.social_comment_id in (select r.id from redigidos r);
  return new;
end;
$$;

revoke execute on function public.fn_redigir_comentarios_ao_anonimizar() from public, anon, authenticated;
grant  execute on function public.fn_redigir_comentarios_ao_anonimizar() to service_role;

-- O gatilho é o da 9812; recriá-lo aqui deixa a migration inteira reaplicável
-- e garante que ele existe em quem aplicar só esta.
drop trigger if exists trg_redigir_comentarios_ao_anonimizar on public.contacts;
create trigger trg_redigir_comentarios_ao_anonimizar
  after update of is_anonymized on public.contacts
  for each row
  when (new.is_anonymized is true and old.is_anonymized is distinct from true)
  execute function public.fn_redigir_comentarios_ao_anonimizar();

notify pgrst, 'reload schema';
