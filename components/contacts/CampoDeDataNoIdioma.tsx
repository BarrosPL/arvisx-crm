"use client";

/**
 * Campo de data escrito no idioma da ORGANIZAÇÃO (`dd/mm/aaaa` em português),
 * não no do navegador.
 *
 * O `<input type="date">` desenha a data no idioma do navegador: na foto da
 * ficha do contato (22/12/2026) uma organização em português mostrava
 * `01/20/2027`. Aqui o texto sai de `diaMesAno` e volta por `lerDiaMesAno`, os
 * dois com a etiqueta do idioma de quem lê (`useTagDeIdioma`). O valor gravado
 * continua `AAAA-MM-DD`, igual ao do campo nativo.
 *
 * Enquanto se digita, o texto fica como está; ao sair do campo, texto válido
 * vira a data, vazio apaga, e texto inválido volta ao valor anterior com aviso.
 */
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { diaMesAno, lerDiaMesAno } from "@/lib/i18n/datas";

interface Props {
  id: string;
  /** `AAAA-MM-DD` ou vazio. */
  valor: string;
  aoMudar: (iso: string) => void;
  disabled?: boolean;
}

export function CampoDeDataNoIdioma({ id, valor, aoMudar, disabled }: Props) {
  const t = useT();
  const tag = useTagDeIdioma();
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [invalido, setInvalido] = useState(false);
  const exemplo = diaMesAno("2026-12-31", tag) ?? "31/12/2026";

  function confirmar() {
    if (rascunho === null) return;
    const texto = rascunho.trim();
    if (texto === "") {
      aoMudar("");
      setInvalido(false);
    } else {
      const iso = lerDiaMesAno(texto, tag);
      if (iso) {
        aoMudar(iso);
        setInvalido(false);
      } else {
        setInvalido(true);
      }
    }
    setRascunho(null);
  }

  return (
    <>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={exemplo}
        value={rascunho ?? diaMesAno(valor, tag) ?? ""}
        onChange={(e) => setRascunho(e.target.value)}
        onBlur={confirmar}
        disabled={disabled}
        aria-invalid={invalido || undefined}
      />
      {invalido && (
        <p className="text-[13px] text-error-fg" role="alert">
          {t("Data inválida.")}
        </p>
      )}
    </>
  );
}
