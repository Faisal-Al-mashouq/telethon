import { Suspense } from "react";
import { IncidentsScreen } from "@/features/incidents/IncidentsScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("incidents");

export default function IncidentsPage() {
  return (
    <Suspense>
      <IncidentsScreen />
    </Suspense>
  );
}
