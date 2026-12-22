import { useT } from "@/hooks/i18n/useT";
import type { OrigemDoContato } from "@/lib/leads/origem-do-contato";

const ROTULO_PADRAO = "text-xs uppercase text-muted-foreground";

function NivelDaOrigem({
  rotulo,
  valor,
  classe,
}: {
  rotulo: string;
  valor: string | null;
  classe: { dt: string; dd: string };
}) {
  if (!valor) return null;
  return (
    <div>
      <dt className={classe.dt}>{rotulo}</dt>
      <dd className={classe.dd}>{valor}</dd>
    </div>
  );
}

/**
 * `doKit`: rótulo e valor no desenho do `K.kv` do protótipo (12px 600, valor
 * 14px), o da ficha do contato. Sem ele, o desenho de sempre (dossiê).
 */
export function NiveisDaOrigem({ origem, doKit = false }: { origem: OrigemDoContato; doKit?: boolean }) {
  const t = useT();
  const classe = doKit
    ? { dt: "text-xs font-semibold text-text-subtle", dd: "mt-0.5 text-sm [overflow-wrap:anywhere]" }
    : { dt: ROTULO_PADRAO, dd: "mt-1 break-words" };
  return (
    <>
      <NivelDaOrigem rotulo={t("Campanha")} valor={origem.campanha} classe={classe} />
      <NivelDaOrigem
        rotulo={origem.googleAds ? t("Grupo de anúncios") : t("Conjunto")}
        valor={origem.conjunto}
        classe={classe}
      />
      <NivelDaOrigem rotulo={t("Anúncio")} valor={origem.anuncio} classe={classe} />
      <NivelDaOrigem rotulo={t("Palavra-chave")} valor={origem.palavraChave} classe={classe} />
      <NivelDaOrigem rotulo={t("Conta do Google Ads")} valor={origem.contaGoogle} classe={classe} />
      <NivelDaOrigem rotulo={t("Posicionamento")} valor={origem.posicionamento} classe={classe} />
      {origem.semPosicionamentoDeAnuncio && (
        <div>
          <dt className={classe.dt}>{t("Posicionamento")}</dt>
          <dd className={doKit ? "mt-0.5 text-sm text-text-subtle" : "mt-1 text-sm text-muted-foreground"}>
            {t("A plataforma não informa o posicionamento de cada clique em anúncio.")}
          </dd>
        </div>
      )}
    </>
  );
}
