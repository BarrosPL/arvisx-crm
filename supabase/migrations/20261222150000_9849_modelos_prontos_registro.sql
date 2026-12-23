-- manifest: **Modelos prontos (pacotes por setor): o registro do que foi instalado.** Duas tabelas novas — `pacote_instalacoes` (uma instalação de um modelo numa empresa: ramo, versão, estado, modo e as respostas dadas ao Vix; uma viva por organização e pacote) e `pacote_itens` (o recibo de cada item: criado, reaproveitado, renomeado, rascunho, pulado, falhou, desfeito ou arquivado, com o ponteiro para o item e o hash para detectar edição à mão). É o que a tela "O que foi instalado", o desfazer e a versão nova oferecida leem. Leitura de gerente para cima; só o servidor escreve. Nada muda para quem não instala um modelo.
--
-- 9849 — Modelos prontos: o registro da instalação.
--
-- Faixa 98xx, a do fork (ArvisX CRM). A 9848 é a maior da `main` em 22/12/2026.
-- Plano aprovado: `docs/arvisx/nichos/PLANO-INSTALADOR.md` §3.4 (nomes internos
-- "pacote"/"ramo"; na tela "Modelos prontos"/"segmento").
--
-- ═══ Por quê ═══
--
-- O instalador aplica um modelo pronto (funis, campos, tags, respostas rápidas,
-- tipos de agendamento, proposta, follow-ups...) e PRECISA lembrar o que fez:
--   * para rodar de novo sem duplicar (seis peças não têm nome único no banco;
--     a idempotência vem daqui, procurando primeiro o id gravado);
--   * para desfazer só o que o modelo criou — nunca o que já era da empresa
--     (`reaproveitado`), nunca dado de cliente;
--   * para oferecer a versão nova item por item (D6), sem tocar no que a
--     empresa editou à mão (`hash_instalado` diferente do atual).
-- Nenhuma tabela ganha coluna de origem (seriam vinte migrations e DIRC diz
-- Referenciar): o registro aponta para o item.
--
-- ═══ Decisões ═══
--
-- * `pacote_id` sem lista no CHECK, só o formato: a 2ª leva de modelos é só
--   conteúdo (plano §6.3) e não pode exigir migration. O id válido é o do
--   manifesto, validado pela rota.
-- * `alvo_tabela` é vocabulário fechado (anti-pattern 8). Item que mora em jsonb
--   aponta para "pipeline_id#key" (campo) ou para o nome da tag.
-- * Uma instalação viva por (organização, pacote): índice único parcial fora de
--   `desfeito`. Reinstalar depois de desfazer cria uma linha nova; o histórico
--   não some.
-- * Leitura de `manager` para cima (a tela de Configurar › Empresa › Modelos
--   prontos); escrita só pelo servidor (o motor usa o pool de serviço e filtra a
--   organização em toda consulta). Sem função nova.
-- * Par TypeScript dos CHECKs: `lib/pacotes-de-ramo/vocabulario.ts`.
--
-- Idempotente: `if not exists`, policies recriadas, grants repetíveis.

create table if not exists public.pacote_instalacoes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  pacote_id text not null,
  versao integer not null,
  estado text not null default 'instalando',
  modo text not null default 'tela',
  respostas jsonb not null default '{}'::jsonb,
  instalado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pacote_instalacoes_pacote_id_check check (pacote_id ~ '^[a-z][a-z0-9_]{1,39}$'),
  constraint pacote_instalacoes_versao_check check (versao >= 1),
  constraint pacote_instalacoes_estado_check
    check (estado = any (array['instalando', 'concluido', 'parcial', 'desfeito'])),
  constraint pacote_instalacoes_modo_check
    check (modo = any (array['tela', 'vix_leva', 'vix_comigo', 'vix_pra_mim'])),
  constraint pacote_instalacoes_respostas_objeto check (jsonb_typeof(respostas) = 'object'),
  constraint pacote_instalacoes_org_id_uq unique (organization_id, id)
);

comment on table public.pacote_instalacoes is
  'Modelos prontos (pacotes de ramo): uma linha por instalação de um modelo numa empresa — ramo, versão, estado, modo (tela ou Vix) e as respostas dadas ao Vix. Uma viva por (organização, pacote). Leitura de gerente para cima; só o servidor escreve. Migration 9849.';

create unique index if not exists pacote_instalacoes_viva_por_pacote_uq
  on public.pacote_instalacoes (organization_id, pacote_id)
  where estado <> 'desfeito';

create table if not exists public.pacote_itens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  instalacao_id uuid not null,
  peca text not null,
  chave text not null,
  alvo_tabela text,
  alvo_id text,
  situacao text not null,
  hash_instalado text,
  versao_do_item integer not null default 1,
  motivo text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pacote_itens_instalacao_fk foreign key (organization_id, instalacao_id)
    references public.pacote_instalacoes (organization_id, id) on delete cascade,
  constraint pacote_itens_peca_check
    check (peca = any (array['funis', 'campos', 'tags', 'respostas', 'agendamentos', 'produtos', 'proposta',
                             'metas', 'followups', 'automacoes', 'modelosWhatsapp', 'equipe'])),
  constraint pacote_itens_situacao_check
    check (situacao = any (array['criado', 'reaproveitado', 'renomeado', 'rascunho', 'pulado', 'falhou',
                                 'desfeito', 'arquivado'])),
  constraint pacote_itens_alvo_tabela_check
    check (alvo_tabela is null or alvo_tabela = any (array['crm_pipelines', 'crm_stages',
      'crm_pipelines.settings.fields', 'organizations.settings.tags', 'message_templates',
      'calendar_event_types', 'proposal_templates', 'followup_flow_pointers', 'equipe_pronta_perfis'])),
  constraint pacote_itens_alvo_completo check ((alvo_tabela is null) = (alvo_id is null)),
  constraint pacote_itens_chave_check check (chave ~ '^[a-z0-9][a-z0-9_:-]{0,120}$'),
  constraint pacote_itens_um_por_chave_uq unique (instalacao_id, peca, chave)
);

comment on table public.pacote_itens is
  'Modelos prontos: o recibo de cada item que uma instalação criou, reaproveitou, renomeou, guardou como rascunho, pulou ou desfez. alvo_tabela/alvo_id apontam para o item na empresa (jsonb: "pipeline_id#key" ou o nome da tag). hash_instalado detecta edição à mão. Migration 9849.';

create index if not exists pacote_itens_org_instalacao_idx
  on public.pacote_itens (organization_id, instalacao_id);

alter table public.pacote_instalacoes enable row level security;
alter table public.pacote_itens enable row level security;

drop policy if exists tenant_isolation_pacote_instalacoes_select on public.pacote_instalacoes;
create policy tenant_isolation_pacote_instalacoes_select on public.pacote_instalacoes
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

drop policy if exists tenant_isolation_pacote_itens_select on public.pacote_itens;
create policy tenant_isolation_pacote_itens_select on public.pacote_itens
  for select using (
    (select public.fn_is_platform_admin())
    or ((organization_id in (select public.fn_user_org_ids()))
        and public.fn_role_at_least(organization_id, 'manager'))
  );

-- `ALTER DEFAULT PRIVILEGES … GRANT ALL ON TABLES TO anon` do baseline alcança
-- toda tabela criada depois dele: sem estes revokes, a anon key leria tudo.
revoke all on public.pacote_instalacoes from anon, authenticated;
revoke all on public.pacote_itens from anon, authenticated;
grant select on public.pacote_instalacoes to authenticated;
grant select on public.pacote_itens to authenticated;
grant all on public.pacote_instalacoes to service_role;
grant all on public.pacote_itens to service_role;
