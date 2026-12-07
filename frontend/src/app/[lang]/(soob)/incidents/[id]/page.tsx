import { Suspense } from "react";
import { IncidentScreen } from "@/features/incidents/IncidentScreen";

export const metadata = { title: "Incident" };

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
