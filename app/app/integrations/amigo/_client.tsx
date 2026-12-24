"use client";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useCallback, useState, useLayoutEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BotaoMaisAbas, listaDeAbasSegmentadaNoCelular } from "@/components/area/FolhaDeOpcoes";
import { BarraDaSubtela, ItemDoMenuDaSubtela } from "@/components/shell/BarraDaSubtela";
import { cn } from "@/lib/utils";
import { AmigoConfig } from "./_config";
import { AmigoMutationBoundary } from "./_mutation-boundary";
import { AmigoAgenda } from "./_agenda";
import { AmigoPatients } from "./_patients";
import { AmigoCatalogs } from "./_catalogs";
import { ContactPicker, type ContactChoice } from "./_contacts";
import { amigoRequest, AmigoUiError, pinAmigoConnection } from "./_api";
import { useLoad } from "./_hooks";
import { Notice, Panel } from "./_ui";
import type { AmigoSafeConfig, Tab } from "./_types";

export function AmigoClient({
  initialConfig,
  canConfigure,
  canManage = true,
  initialTab = "config",
  initialContactId,
}: {
  initialConfig: AmigoSafeConfig;
  canConfigure: boolean;
  canManage?: boolean;
  initialTab?: Tab;
  initialContactId?: string;
}) {
  const t = useT();
  const tagDoIdioma = useTagDeIdioma();
  const [config, setConfig] = useState(initialConfig);
  useLayoutEffect(() => pinAmigoConnection(config.connection_id), [config.connection_id]);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [visited, setVisited] = useState<Tab[]>([initialTab]);
  const [contact, setContact] = useState<ContactChoice | null>(null);
  const selectContact = useCallback((value: ContactChoice | null) => setContact(value), []);
  const tabs: [Tab, string][] = [
    ["config", t("Configuração")],
    ["agenda", t("Agenda")],
    ["pacientes", t("Pacientes")],
    ["catalogos", t("Catálogos")],
  ];
  const trocarDeAba = (value: string) => {
    const next = value as Tab;
    setTab(next);
    setVisited((current) => (current.includes(next) ? current : [...current, next]));
  };
  return (
    <div className="w-full min-w-0 space-y-6">
      <AmigoMutationBoundary key={config.connection_id}>
        {/* Celular (protótipo `#/integracoes/amigo`): barra da sub-tela com voltar
            para o Mais, "Amigo" no meio e "Abrir agenda" no "…". */}
        <BarraDaSubtela
          voltar={{ href: "/app/mais", rotulo: t("Mais") }}
          titulo={t("Amigo")}
          menu={
            <ItemDoMenuDaSubtela icone="agenda" href="/app/agenda">
              {t("Abrir agenda")}
            </ItemDoMenuDaSubtela>
          }
        />
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight max-lg:sr-only lg:text-4xl lg:leading-[1.05]">{t("Amigo")}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Pacientes, recursos da clínica e consultas na mesma operação.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-md border px-3 py-1 text-sm">
              {config.active
                ? t("Agenda principal: Amigo")
                : config.configured
                  ? t("Conexão configurada")
                  : t("Aguardando configuração")}
            </span>
            <Button asChild variant="outline" className="max-lg:hidden">
              <Link href="/app/agenda">{t("Abrir agenda")}</Link>
            </Button>
          </div>
        </header>
        {config.configured && (
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>
              {t("Última sincronização:")}{" "}
              {config.last_sync_at
                ? new Date(config.last_sync_at).toLocaleString(tagDoIdioma, {
                    timeZone: config.timezone,
                  })
                : t("Ainda não realizada")}
            </span>
            {config.last_error && (
              <p role="alert">
                {t(
                  "Não foi possível sincronizar. Um administrador pode testar a conexão na aba Configuração.",
                )}
              </p>
            )}
          </div>
        )}
        <Tabs
          value={tab}
          onValueChange={trocarDeAba}
        >
          {/* Celular: segmentado com 3 abas e o resto em "Mais abas" (regra 619).
              Do `lg` para cima vale o mesmo de antes (inline-flex, largura do texto). */}
          <TabsList className={cn("h-auto lg:inline-flex lg:w-auto lg:flex-wrap", listaDeAbasSegmentadaNoCelular(3))}>
            {tabs.map(([value, label]) => (
              <TabsTrigger
                key={value}
                id={`amigo-tab-${value}`}
                aria-controls={`amigo-panel-${value}`}
                value={value}
              >
                {label}
              </TabsTrigger>
            ))}
            <BotaoMaisAbas
              testId="amigo-mais-abas"
              aoEscolher={trocarDeAba}
              abas={tabs.map(([value, label]) => ({ valor: value, rotulo: label, atual: tab === value }))}
            />
          </TabsList>
        </Tabs>
        {visited.some((value) => value !== "config") && config.configured && (
          <div hidden={tab === "config"}>
            <Panel
              title={t("Contexto do atendimento")}
              description={t(
                "Escolha o contato que receberá a comunicação. A seleção do paciente e o vínculo são explícitos.",
              )}
            >
              <ContactPicker
                selected={contact}
                onSelect={selectContact}
                initialContactId={initialContactId}
              />
              {contact && (
                <Link className="text-sm underline" href={`/app/contacts/${contact.id}`}>
                  {t("Voltar à ficha do contato")}
                </Link>
              )}
            </Panel>
          </div>
        )}
        {tabs
          .filter(([value]) => visited.includes(value))
          .map(([value]) => (
            <section
              key={`${value}:${config.connection_id ?? "none"}:${value === "config" ? "" : (contact?.id ?? "global")}`}
              role="tabpanel"
              id={`amigo-panel-${value}`}
              aria-labelledby={`amigo-tab-${value}`}
              hidden={tab !== value}
              className="min-w-0 space-y-6"
            >
              {value === "config" ? (
                <AmigoConfig config={config} canConfigure={canConfigure} onChange={setConfig} />
              ) : !config.configured ? (
                <Panel title={t("Conexão necessária")}>
                  <p className="text-sm">
                    {t(
                      "Um administrador precisa salvar e testar o token na aba Configuração para acessar estes recursos.",
                    )}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setVisited((current) =>
                        current.includes("config") ? current : [...current, "config"],
                      );
                      setTab("config");
                    }}
                  >
                    {t("Abrir configuração")}
                  </Button>
                </Panel>
              ) : value === "agenda" ? (
                <>
                  <AmigoAgenda
                    initialConfig={config}
                    canManage={canManage}
                    contactId={contact?.id}
                    onSync={async () => setConfig(await amigoRequest<AmigoSafeConfig>(""))}
                  />
                  {canManage && <PendingOperations />}
                </>
              ) : value === "pacientes" ? (
                <AmigoPatients config={config} contact={contact} canManage={canManage} />
              ) : (
                <AmigoCatalogs />
              )}
            </section>
          ))}
      </AmigoMutationBoundary>
    </div>
  );
}
function PendingOperations() {
  const t = useT();
  const loader = useCallback(async () => {
    const result = await amigoRequest<{
      operations: { id: string; operation: string; state: string; created_at: string }[];
    }>("/links");
    if (!result || !Array.isArray(result.operations)) throw new AmigoUiError("invalid_response");
    return result;
  }, []);
  const operations = useLoad(loader);
  const names: Record<string, string> = {
    attendance_create: t("Marcação"),
    attendance_cancel: t("Cancelamento"),
    attendance_status: t("Atualização de presença"),
    attendance_reschedule: t("Remarcação"),
    patient_create: t("Cadastro de paciente"),
    patient_update: t("Atualização de paciente"),
  };
  return (
    <Panel
      title={t("Operações pendentes")}
      description={t(
        "Confira a agenda ou o cadastro diretamente no Amigo antes de tomar outra ação. Uma pendência não confirma o resultado.",
      )}
    >
      <Button
        variant="outline"
        disabled={operations.loading}
        onClick={() => void operations.refresh()}
      >
        {t("Atualizar pendências")}
      </Button>
      <Notice error={operations.error} loading={operations.loading} />
      {operations.data?.operations.length === 0 && (
        <p className="text-sm">{t("Nenhuma operação pendente.")}</p>
      )}
      {operations.data?.operations.map((item) => (
        <div key={item.id} className="rounded-md border p-3 text-sm">
          <p className="font-medium">
            {names[item.operation] ?? t("Operação Amigo")} · {t("resultado a conferir")}
          </p>
          <p className="text-xs break-all text-muted-foreground">{t("Protocolo:")} {item.id}</p>
          <p>
            {t(
              "Confira o resultado com a equipe da clínica. Não repita a solicitação enquanto houver dúvida.",
            )}
          </p>
        </div>
      ))}
    </Panel>
  );
}
