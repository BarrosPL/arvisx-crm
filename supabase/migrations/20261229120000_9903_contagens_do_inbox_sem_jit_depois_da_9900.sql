-- manifest: **As contagens do Inbox continuam sem JIT depois da reconciliação 9900.** A 9874 do upstream (Deskcomm, bloco C da sincronização) desliga o JIT de `fn_inbox_contagens` com `alter function ... set jit = off`, mas roda ANTES da nossa 9900, cujo `create or replace` descarta o ajuste. Esta migration repete o mesmo `alter` depois da 9900. O `baseline.sql` já termina com ele. Idempotente, nenhuma linha de dado muda.
--
-- 9902 — reconciliação da 9900 (ArvisX) com a 9874 (Deskcomm, bloco C da sincronização).
-- Sem ela, o banco que sobe pela cadeia fica com a função sem `jit = off` e diverge do
-- banco que sobe pelo baseline (tests/invariants/baseline-e-cadeia-chegam-ao-mesmo-schema.test.ts).

alter function public.fn_inbox_contagens(
  uuid, uuid, uuid, uuid, boolean, uuid, uuid[], text[], boolean, text[], text[],
  uuid[], uuid[], integer
) set jit = off;
