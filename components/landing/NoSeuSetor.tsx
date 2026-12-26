"use client";

import { useState } from "react";

/**
 * "Veja o Arvisx CRM funcionando no seu setor" (landing aprovada em 26/12/2026):
 * três setores e seis passos; a tela da direita é a foto real do sistema (conta
 * de teste, nomes e telefones desfocados) daquele setor e daquele passo. As
 * fotos ficam em `public/img/landing/setor/<setor>/<passo>.webp`. Os textos
 * chegam traduzidos da página.
 */

export interface TextosDoSetor {
  eyebrow: string;
  titulo: string;
  texto: string;
  rotuloSetor: string;
  alt: string;
  nota: string;
  /** O endereço na barra da janela (o domínio da própria vitrine). */
  endereco: string;
}

const FOTO = { largura: 1568, altura: 726 } as const;

export function NoSeuSetor({
  nichos,
  telas,
  textos,
}: {
  nichos: Array<{ chave: string; nome: string }>;
  telas: Array<{ chave: string; titulo: string; texto: string }>;
  textos: TextosDoSetor;
}) {
  const [nicho, setNicho] = useState(nichos[0]!.chave);
  const [tela, setTela] = useState(telas[0]!.chave);
  return (
    <section className="faixa claro" id="no-seu-setor">
      <div className="miolo">
        <div className="cabeca centro">
          <p className="eyebrow">{textos.eyebrow}</p>
          <h2>{textos.titulo}</h2>
          <p>{textos.texto}</p>
          <div className="v2-ciclo ns-nichos" role="group" aria-label={textos.rotuloSetor}>
            {nichos.map((n) => (
              <button
                key={n.chave}
                type="button"
                data-nicho={n.chave}
                aria-pressed={n.chave === nicho}
                onClick={() => setNicho(n.chave)}
              >
                {n.nome}
              </button>
            ))}
          </div>
        </div>
        <div className="ns-corpo">
          <ol className="ns-passos">
            {telas.map((t, i) => (
              <li key={t.chave}>
                <button type="button" data-tela={t.chave} aria-pressed={t.chave === tela} onClick={() => setTela(t.chave)}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <b>{t.titulo}</b>
                  <small>{t.texto}</small>
                </button>
              </li>
            ))}
          </ol>
          <figure className="ns-tela">
            <div className="ns-barra">
              <i />
              <i />
              <i />
              <em>{textos.endereco}</em>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- captura estática, mesma marcação do protótipo */}
            <img
              id="ns-img"
              src={`/img/landing/setor/${nicho}/${tela}.webp`}
              alt={textos.alt}
              width={FOTO.largura}
              height={FOTO.altura}
              loading="lazy"
            />
          </figure>
        </div>
        <p className="v2-def" style={{ textAlign: "center" }}>
          {textos.nota}
        </p>
      </div>
    </section>
  );
}
