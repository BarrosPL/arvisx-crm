import { redirect } from "next/navigation";

/** Financeiro › Ajustes sem seção: a primeira lista, Contas. */
export default function Page() {
  redirect("/app/financeiro/ajustes/contas");
}
