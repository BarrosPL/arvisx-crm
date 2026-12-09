-- manifest: **Reconciliação pós-merge do Deskcomm 1.141 (ArvisX).** A 9328 do upstream recria `fn_channel_sessions_ligacao_ao_provedor_e_do_servidor` sem as colunas `meta_social_*` da 9800 do ArvisX; num banco ArvisX ela roda DEPOIS da 9800 e apagaria a trava da conexão direta do Instagram/Messenger. Esta migration regrava a função com as duas coisas (procedência 9328 + `meta_social_*` 9800), idêntica à última definição do `baseline.sql`; e reaplica `fn_aplicar_travas_de_suporte()`, porque tabelas novas do upstream (`contact_identities`, `catalog_feed_sources`) nascem sem as policies `support_write_*` quando o banco não é instalação nova. Idempotente, sem dados.
--
-- Ordem em produção: `deploy/arvisx/crm/migracoes-pos-baseline.txt` lista esta
-- migration DEPOIS de todas as do upstream. O baseline não ganha bloco novo: a
-- última definição dele já é esta (bloco da 9800, que o merge combinou).

create or replace function public.fn_channel_sessions_ligacao_ao_provedor_e_do_servidor()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then
    -- `new` é nulo no DELETE: devolvê-lo cancelaria a exclusão do servidor.
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.zernio_credencial_da_instalacao then
      raise exception 'canal_ligacao_ao_provedor_e_do_servidor' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.zernio_credencial_da_instalacao
       or new.zernio_account_id is not null
       or new.zernio_profile_id is not null
       or new.zernio_webhook_id is not null
       -- 9104: a credencial do número oficial também é do servidor.
       or new.meta_token_encrypted is not null
       or new.meta_phone_number_id is not null
       or new.meta_waba_id is not null
       -- 9328: e a PROCEDÊNCIA da conexão também.
       or new.meta_connection_origin is not null
       -- 9800: a conexão direta do Instagram e do Messenger também.
       or new.meta_social_account_id is not null
       or new.meta_social_page_id is not null
       or new.meta_social_token_encrypted is not null then
      raise exception 'canal_ligacao_ao_provedor_e_do_servidor' using errcode = '42501';
    end if;
    return new;
  end if;
  if (new.zernio_credencial_da_instalacao, new.zernio_account_id, new.zernio_profile_id, new.zernio_webhook_id)
       is distinct from
     (old.zernio_credencial_da_instalacao, old.zernio_account_id, old.zernio_profile_id, old.zernio_webhook_id)
     -- 9104: a credencial do número oficial também é do servidor.
     -- 9328: a procedência da conexão anda junto.
     or (new.meta_token_encrypted, new.meta_phone_number_id, new.meta_waba_id, new.meta_connection_origin)
       is distinct from
     (old.meta_token_encrypted, old.meta_phone_number_id, old.meta_waba_id, old.meta_connection_origin)
     -- 9800: a conexão direta do Instagram e do Messenger também.
     or (new.meta_social_account_id, new.meta_social_page_id, new.meta_social_token_encrypted)
       is distinct from
     (old.meta_social_account_id, old.meta_social_page_id, old.meta_social_token_encrypted)
     or (old.zernio_credencial_da_instalacao and
         (new.archived_at, new.provider, new.organization_id, new.phone_number)
           is distinct from
         (old.archived_at, old.provider, old.organization_id, old.phone_number)) then
    raise exception 'canal_ligacao_ao_provedor_e_do_servidor' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.fn_channel_sessions_ligacao_ao_provedor_e_do_servidor() from public, anon, authenticated;

-- Travas do modo suporte (0220/0274) nas tabelas que as migrations do upstream
-- criaram sem chamá-las. Num banco ArvisX existente nada reaplica o baseline, e
-- sem isto a sessão de suporte grava em `contact_identities` e
-- `catalog_feed_sources`. A função só cria o que falta.
select public.fn_aplicar_travas_de_suporte();
