import { Suspense } from "react";
import { IncidentScreen } from "@/features/incidents/IncidentScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("incident");

export default async function IncidentPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense>
      <IncidentScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
