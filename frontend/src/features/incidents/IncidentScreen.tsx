"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/app/PageContainer";
import { useScreenState } from "@/components/app/useScreenState";
import { buttonStyles } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { stageAt } from "@/data/selectors";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { InvestigatingSteps } from "@/features/console/InvestigatingSteps";
import { VerdictCard } from "@/features/console/VerdictCard";
import { AffectedCustomers } from "./AffectedCustomers";
import { IncidentHeader } from "./IncidentHeader";
import { IncidentTimeline } from "./IncidentTimeline";
import { OwnerStatus } from "./OwnerStatus";
import { StorefrontCard } from "./StorefrontCard";
import { UpdatePreview } from "./UpdatePreview";

const fill = "min-h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

/** One incident: root cause, who is affected, what they are told, who is fixing it and how it went. */
export function IncidentScreen({ id }: { id: string }) {
  const t = useT("incident");
  const tc = useT("common");
  const { locale } = useLocale();
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();

  if (state === "loading")
    return <IncidentSkeleton label={tc("states.loading")} />;
  if (state === "error") {
    return (
      <div className={`grid place-items-center ${fill}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }

  const back = (
    <Link
      href={`/${locale}/incidents`}
      className={buttonStyles({ variant: "secondary", size: "sm" })}
    >
      <ArrowLeft aria-hidden="true" className="rtl:-scale-x-100" />
      {t("notFound.back")}
    </Link>
  );

  if (state === "empty") {
    return (
      <div className={`grid place-items-center ${fill}`}>
        <StatePanel
          kind="empty"
          title={t("list.emptyTitle")}
          body={t("list.emptyBody")}
        />
      </div>
    );
  }

  const incident = data.incidents[id];
  const lead = incident ? data.cases[incident.caseIds[0]] : undefined;
  if (!incident || !lead) {
    return (
      <div className={`grid place-items-center ${fill}`}>
        <StatePanel
          kind="not-found"
          title={t("notFound.title", { id })}
          body={t("notFound.body")}
          action={back}
        />
      </div>
    );
  }

  return (
    <PageContainer>
      <IncidentHeader data={data} incident={incident} now={now} />
      <div className="grid grid-cols-[minmax(0,1fr)_24rem] items-start gap-5">
        <div className="min-w-0 space-y-5">
          {stageAt(lead, now) === "investigating" ? (
            <InvestigatingSteps kase={lead} now={now} />
          ) : (
            <VerdictCard kase={lead} />
          )}
          <AffectedCustomers data={data} incident={incident} now={now} />
          <UpdatePreview data={data} incident={incident} />
        </div>
        <aside className="space-y-5">
          <OwnerStatus data={data} incident={incident} now={now} />
          <StorefrontCard data={data} incident={incident} now={now} />
          <IncidentTimeline data={data} incident={incident} />
        </aside>
      </div>
    </PageContainer>
  );
}

function IncidentSkeleton({ label }: { label: string }) {
  return (
    <PageContainer role="status" aria-label={label}>
      <div className="space-y-3">
        <Skeleton className="h-5 w-72" />
        <Skeleton className="h-8 w-1/2" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_24rem] gap-5">
        <div className="space-y-5">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
        <div className="space-y-5">
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    </PageContainer>
  );
}
