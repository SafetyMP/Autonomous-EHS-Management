"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  FieldOutboxStatusBar,
  FieldOutboxSuccessToast,
  FieldOutboxUiProvider,
} from "@/components/field-outbox-ui-bridge";
import { FieldOutboxGlobalSync } from "@/components/field-outbox-global-sync";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { DashboardAuthenticatedLayout } from "@/components/dashboard-authenticated-layout";
import { DashboardWhatsNewBanner } from "@/components/dashboard/dashboard-whats-new-banner";
import { OrgProvider, useOrg } from "@/components/org-context";
import { isFieldOutboxEnabled } from "@/lib/offline/fieldOutbox";
import { trpc } from "@/trpc/react";

/**
 * Session + org gate for the sole shell (ADR-UX-002 / AC-012).
 * Must wrap children with DashboardAuthenticatedLayout — no parallel tree.
 */
export function DashboardShell({
  children,
  workspaceWidth = "wide",
}: {
  children: React.ReactNode;
  /** `wide` supports command-center layout; `standard` restores legacy density. */
  workspaceWidth?: "standard" | "wide";
}) {
  const { data: session, isPending } = authClient.useSession();

  const [signOutState, setSignOutState] = useState<"idle" | "pending" | "failed" | "done">("idle");

  async function signOut() {
    if (signOutState === "pending") return;
    setSignOutState("pending");
    const result = await authClient.signOut().catch(() => null);
    if (!result || result.error || !result.data?.success) {
      setSignOutState("failed");
      return;
    }

    setSignOutState("done");
    // Better Auth handles the provider's end-session redirect when present.
    if (result.data.redirect && result.data.url) return;
    // End this document's query cache and outbox loop. Replace the current
    // dashboard history entry so Back does not immediately reopen it.
    window.location.replace("/");
  }

  if (signOutState === "done") {
    return <p role="status">Signed out.</p>;
  }

  if (isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-1 items-center justify-center p-8 text-base text-text-muted"
      >
        Loading session…
      </div>
    );
  }

  if (!session?.user) {
    return (
      <div
        role="alert"
        className={`mx-auto max-w-[90rem] flex-1 p-6 text-base text-red-700`}
      >
        Session expired. Please sign in again.
      </div>
    );
  }

  const shellMax = workspaceWidth === "wide" ? "max-w-[90rem]" : "max-w-6xl";
  const sessionDense = workspaceWidth === "wide";

  return (
    <>
      {signOutState === "failed" && (
        <p role="alert" className="p-4 text-red-700">
          Could not confirm sign-out. Please try again.
        </p>
      )}
      <OrgGate
        shellMax={shellMax}
        sessionDense={sessionDense}
        signOut={signOut}
        signingOut={signOutState === "pending"}
        session={session}
      >
        {children}
      </OrgGate>
    </>
  );
}

function OrgGate({
  children,
  shellMax,
  sessionDense,
  signOut,
  signingOut,
  session,
}: {
  children: React.ReactNode;
  shellMax: string;
  sessionDense: boolean;
  signOut: () => void;
  signingOut: boolean;
  session: { user: { id: string; name: string; email: string } };
}) {
  const { data: orgs, isLoading } = trpc.organization.mine.useQuery();

  if (isLoading) {
    return (
      <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center p-8 text-base text-text-muted">
        Loading organizations…
      </div>
    );
  }

  if (!orgs?.length) {
    return (
      <div className="mx-auto max-w-[90rem] flex-1 p-6">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-base text-amber-950">
          <p className="font-semibold text-amber-950">No organization membership</p>
          <p className="mt-1 text-amber-900">
            After running <code className="rounded bg-amber-100 px-1">npm run db:seed</code>{" "}
            with your email in{" "}
            <code className="rounded bg-amber-100 px-1">SEED_ADMIN_EMAIL</code>, refresh this
            page to load ISO workspaces and permissions.
          </p>
        </div>
      </div>
    );
  }

  return (
    <OrgProvider organizations={orgs} userId={session.user.id}>
      <FieldOutboxUiProvider>
        <FieldOutboxGlobalSync />
        <DashboardAuthenticatedLayout>
          <DashboardWorkspace
            shellMax={shellMax}
            sessionDense={sessionDense}
            session={session}
            signOut={signOut}
            signingOut={signingOut}
          >
            {children}
          </DashboardWorkspace>
          {/* Additive success toast only — failures stay in FieldOutboxStatusBar (ADR-UX-003). */}
          <FieldOutboxSuccessToast />
        </DashboardAuthenticatedLayout>
      </FieldOutboxUiProvider>
    </OrgProvider>
  );
}

function DashboardWorkspace({
  children,
  shellMax,
  sessionDense,
  session,
  signOut,
  signingOut,
}: {
  children: React.ReactNode;
  shellMax: string;
  sessionDense: boolean;
  session: { user: { id: string; name: string; email: string } };
  signOut: () => void;
  signingOut: boolean;
}) {
  const { organizationId } = useOrg();
  const outboxOn = isFieldOutboxEnabled();

  return (
    <div
      data-dashboard-shell="workspace"
      data-organization-id={organizationId ?? ""}
      data-field-outbox-enabled={outboxOn ? "1" : "0"}
      className={`mx-auto flex w-full ${shellMax} flex-1 flex-col gap-[var(--spacing-section)] p-4 sm:p-6`}
    >
      {/* Chrome above skip target — not counted in AC-CF-D005 Today density. */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 text-sm ${
          sessionDense ? "py-2.5 sm:py-2" : "py-3"
        }`}
      >
        <div>
          <span className="text-text-muted">Signed in as </span>
          <span className="font-medium text-foreground">{session.user.name}</span>
          <span className="text-text-muted"> ({session.user.email})</span>
        </div>
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void signOut()}
          className="btn-secondary touch-target"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
      <DashboardBreadcrumbs />
      <main
        id="main-content"
        tabIndex={-1}
        aria-label="Dashboard content"
        className="flex min-h-0 flex-1 flex-col outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
      >
        {/* Status-region-first authority for pending/failed outbox (ADR-UX-003 / AC-015). */}
        <FieldOutboxStatusBar />
        <div key={organizationId} className="min-w-0">{children}</div>
      </main>
      <DashboardWhatsNewBanner />
    </div>
  );
}
