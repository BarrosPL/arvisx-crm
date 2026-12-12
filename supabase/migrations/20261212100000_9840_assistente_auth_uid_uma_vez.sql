-- manifest: **As leituras do Vix (assistente) ficam mais leves no banco.** As quatro policies de leitura das tabelas do assistente que filtram pela pessoa (`assistente_conversas`, `assistente_mensagens`, `assistente_acoes`, `assistente_chamados`) passam a chamar `auth.uid()` uma vez por consulta, dentro de subconsulta, como o resto do banco desde a atualização para o Deskcomm 1.145. Quem vê o quê não muda. Nenhuma linha muda.
--
-- 9840 — ArvisX, atualização Deskcomm 1.145 (12/12/2026).
-- A cerca `tests/invariants/rls-auth-uid-uma-vez-por-consulta.test.ts` (upstream) recusa
-- policy de `public` com `auth.uid()` solto: o Postgres reavalia a função a cada linha. As
-- quatro abaixo nasceram na 9830 (Vix) antes da cerca. Mesma regra, mesma expressão, só
-- com `(select auth.uid())`. O baseline espelha (bloco da 9830).

drop policy if exists tenant_isolation_assistente_conversas_select on public.assistente_conversas;
create policy tenant_isolation_assistente_conversas_select on public.assistente_conversas
  for select to authenticated
  using (organization_id in (select public.fn_user_org_ids()) and user_id = (select auth.uid()));

drop policy if exists tenant_isolation_assistente_mensagens_select on public.assistente_mensagens;
create policy tenant_isolation_assistente_mensagens_select on public.assistente_mensagens
  for select to authenticated
  using (organization_id in (select public.fn_user_org_ids()) and user_id = (select auth.uid()));

drop policy if exists tenant_isolation_assistente_acoes_select on public.assistente_acoes;
create policy tenant_isolation_assistente_acoes_select on public.assistente_acoes
  for select to authenticated
  using (organization_id in (select public.fn_user_org_ids()) and user_id = (select auth.uid()));

drop policy if exists tenant_isolation_assistente_chamados_select on public.assistente_chamados;
create policy tenant_isolation_assistente_chamados_select on public.assistente_chamados
  for select to authenticated
  using (
    organization_id in (select public.fn_user_org_ids())
    and (user_id = (select auth.uid()) or public.fn_user_role_in(organization_id) >= 3)
  );
