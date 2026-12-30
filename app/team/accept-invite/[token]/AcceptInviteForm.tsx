"use client";
import { useActionState } from "react";
import { acceptInviteAction, type AcceptInviteResult } from "@/app/actions/team/acceptInvite";

export function AcceptInviteForm({
  token,
  label,
  failureLabel,
  rateLimitedLabel,
  pendingLabel,
  planLimitLabel,
  suspendedLabel,
}: {
  token: string;
  label: string;
  failureLabel: string;
  rateLimitedLabel: string;
  pendingLabel: string;
  planLimitLabel: string;
  suspendedLabel: string;
}) {
  const [result, submit, pending] = useActionState<AcceptInviteResult | null, FormData>(
    async () => acceptInviteAction(token),
    null,
  );
  return (
    <form action={submit} className="grid gap-4">
      {result && !result.ok && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {result.error === "limite_do_plano"
            ? planLimitLabel
            : result.error === "rate_limited"
              ? rateLimitedLabel
              : result.error === "empresa_suspensa"
                ? suspendedLabel
                : failureLabel}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-cta bg-cta px-4 text-sm font-medium text-cta-foreground hover:bg-cta-hover disabled:opacity-55 lg:h-10"
      >
        {pending ? (
          <span
            aria-hidden
            className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
          />
        ) : null}
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}
