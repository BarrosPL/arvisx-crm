import { notFound } from "next/navigation";

import { ModulosManager } from "@/components/modulos/ModulosManager";
import { loadAuthUser } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { listarModulos } from "@/lib/modulos/service";
import { CabecalhoDoAdmin } from "@/components/admin/CabecalhoDoAdmin";

export const metadata = { title: "Módulos da instalação" };
export const dynamic = "force-dynamic";

/**
 * MÓDULOS OPCIONAIS COM TABELA PRÓPRIA (ADR-0002).
 *
 * Diferente de uma extensão (catálogo remoto, pacote baixado, ativação por organização), um
 * módulo é instalado uma vez NA INSTÂNCIA pelo administrador da instalação — sem organização
 * para escolher, porque D3 é claro: "o corte é por instalação". Por isso esta tela tem
 * escrita (o botão Instalar), ao contrário da vizinha `extensoes/`, que é só leitura porque
 * instalar extensão já tem lar em `/app/extensions`.
 */
export default async function Page() {
  const usuario = await loadAuthUser();
  if (!usuario?.is_platform_admin) notFound();
  const idioma = normalizarIdioma(usuario.locale);
  const t = (s: string) => traduzir(s, idioma);

  const modulos = await listarModulos();

  return (
    <div className="space-y-6" data-testid="tela-modulos-da-instalacao">
      <CabecalhoDoAdmin
        titulo={t("Módulos da instalação")}
        sub={t(
          "Módulos opcionais com tabela própria, criados quando você instala — quem não instala não carrega as tabelas dele. Instalar aqui vale para todas as organizações desta instalação.",
        )}
      />
      <ModulosManager inicial={modulos} />
    </div>
  );
}
