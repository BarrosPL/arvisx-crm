#!/usr/bin/env python3
"""Troca as 3 imagens do serviço `crm` no Easypanel pelos digests de um commit e publica.

É o mesmo caminho do deploy manual que fazíamos à mão, agora chamado pelo
workflow `.github/workflows/deploy-automatico.yml` (ver
docs/arvisx/ci/DEPLOY-AUTOMATICO.md).

Entrada (variáveis de ambiente):
  EASYPANEL_URL     ex.: http://host:3000 (sem /api/trpc)
  EASYPANEL_TOKEN   token da API do Easypanel (pode vir com quebra de linha)
  APP_DIGEST, WORKER_DIGEST, SCHEDULER_DIGEST   sha256:<64 hex>

Argumentos:
  (nenhum)   SECO: lê o serviço, confere que as 3 linhas existem e mostra o que
             trocaria. Não grava nada.
  --publicar grava o env novo, relê e confere, e manda publicar.

Segredo nenhum sai daqui: o env do serviço tem senhas e NUNCA é impresso; o
token também não. Só aparecem o nome de cada imagem e os 12 primeiros
caracteres do digest antes e depois.

As migrações do banco NÃO são responsabilidade deste script: quem as aplica é o
init do próprio serviço (deploy/arvisx/crm/init.sh) quando ele sobe.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

PROJETO = {"projectName": "arvisx", "serviceName": "crm"}

def namespace_das_imagens() -> str:
    """O `IMG_NS` do kit (hostgator-setup-kit/_common.sh) — a âncora única do
    namespace das imagens (tests/unit/namespace-das-imagens.test.ts)."""
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    caminho = os.path.join(raiz, "hostgator-setup-kit", "_common.sh")
    try:
        with open(caminho, encoding="utf-8") as f:
            for linha in f:
                m = re.match(r'^IMG_NS="([^"$]+)"\s*$', linha)
                if m:
                    return m.group(1)
    except OSError:
        pass
    print("::error::não achei IMG_NS em hostgator-setup-kit/_common.sh")
    sys.exit(1)


# Linha do env -> (nome da imagem no GHCR, variável com o digest)
IMAGENS = {
    "APP_IMAGE": ("deskcommcrm", "APP_DIGEST"),
    "WORKER_IMAGE": ("deskcomm-worker", "WORKER_DIGEST"),
    "SCHEDULER_IMAGE": ("deskcomm-scheduler", "SCHEDULER_DIGEST"),
}

DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")


def falha(msg: str) -> "NoReturn":  # type: ignore[name-defined]
    print(f"::error::{msg}")
    sys.exit(1)


def curto(valor: str) -> str:
    """Os 12 primeiros caracteres do digest (depois de `sha256:`), ou um rótulo."""
    if "@sha256:" in valor:
        return valor.split("@sha256:", 1)[1][:12]
    if ":" in valor.rsplit("/", 1)[-1]:
        return "tag " + valor.rsplit(":", 1)[1][:20]
    return "(sem digest)"


class Easypanel:
    def __init__(self, url: str, token: str) -> None:
        self.base = url.rstrip("/") + "/api/trpc/"
        self.cab = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}

    def _abrir(self, req: urllib.request.Request, timeout: int, tolera_demora: bool = False) -> bytes:
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except TimeoutError:
            if tolera_demora:
                print("::warning::o Easypanel não respondeu no prazo; o pedido foi enviado e a publicação segue lá")
                return b""
            falha("o Easypanel não respondeu no prazo")
        except urllib.error.HTTPError as e:
            # O corpo do erro pode ecoar o pedido (e o env); só o código sai.
            falha(f"Easypanel respondeu HTTP {e.code} em {req.full_url.split('?')[0].rsplit('/', 1)[-1]}")
        except urllib.error.URLError as e:
            if tolera_demora and isinstance(e.reason, TimeoutError):
                print("::warning::o Easypanel não respondeu no prazo; o pedido foi enviado e a publicação segue lá")
                return b""
            falha(f"não consegui falar com o Easypanel: {type(e.reason).__name__}")

    def ler(self, proc: str, entrada: dict) -> dict:
        url = self.base + proc + "?input=" + urllib.parse.quote(json.dumps({"json": entrada}))
        dados = json.loads(self._abrir(urllib.request.Request(url, headers=self.cab), 60))
        # A resposta vem como {"json": ...} ou {"result": {"data": {"json": ...}}}.
        if isinstance(dados, dict) and "result" in dados:
            dados = dados["result"].get("data", {})
        return dados.get("json") if isinstance(dados, dict) else None

    def gravar(self, proc: str, entrada: dict, timeout: int = 60, tolera_demora: bool = False) -> None:
        req = urllib.request.Request(
            self.base + proc,
            data=json.dumps({"json": entrada}).encode(),
            headers=self.cab,
            method="POST",
        )
        self._abrir(req, timeout, tolera_demora)


def env_do_servico(ep: Easypanel) -> str:
    s = ep.ler("services.compose.inspectService", PROJETO)
    if not isinstance(s, dict) or not isinstance(s.get("env"), str):
        falha("a resposta do inspectService não trouxe o campo `env` em texto")
    return s["env"]


def main() -> None:
    publicar = sys.argv[1:] == ["--publicar"]
    if sys.argv[1:] not in ([], ["--publicar"]):
        falha("uso: publicar-no-easypanel.py [--publicar]")

    url = os.environ.get("EASYPANEL_URL", "").strip()
    token = os.environ.get("EASYPANEL_TOKEN", "").strip()
    if not url or not token:
        falha("EASYPANEL_URL e EASYPANEL_TOKEN são obrigatórios")

    ns = namespace_das_imagens()
    novo: dict[str, str] = {}
    for chave, (nome, var) in IMAGENS.items():
        imagem = f"{ns}/{nome}"
        d = os.environ.get(var, "").strip()
        if not DIGEST.match(d):
            falha(f"{var} ausente ou fora do formato sha256:<64 hex>")
        novo[chave] = f"{imagem}@{d}"

    ep = Easypanel(url, token)
    env = env_do_servico(ep)

    linhas = env.split("\n")
    vistas: set[str] = set()
    mudou = False
    for i, linha in enumerate(linhas):
        chave = linha.split("=", 1)[0].strip()
        if chave in novo:
            antes = linha.split("=", 1)[1] if "=" in linha else ""
            print(f"{chave}: {novo[chave].split('@')[0]} {curto(antes)} -> {curto(novo[chave])}")
            if antes.strip() != novo[chave]:
                mudou = True
            linhas[i] = f"{chave}={novo[chave]}"
            vistas.add(chave)

    faltam = sorted(set(novo) - vistas)
    if faltam:
        falha("o env do serviço não tem a(s) linha(s): " + ", ".join(faltam))

    if not mudou:
        print("As 3 imagens já estão nestes digests: nada a publicar.")
        return

    if not publicar:
        print("SECO: nada foi gravado (use --publicar).")
        return

    ep.gravar("services.compose.updateEnv", dict(PROJETO, env="\n".join(linhas), createDotEnv=True))
    conferido = env_do_servico(ep)
    if not all(v in conferido for v in novo.values()):
        falha("relido o env depois de gravar, os 3 digests NÃO estão lá — não publiquei")
    print("env gravado e conferido (3 digests presentes)")

    ep.gravar("services.compose.deployService", PROJETO, timeout=60, tolera_demora=True)
    print("publicação pedida ao Easypanel (deployService)")


if __name__ == "__main__":
    main()
