import { Suspense } from "react";
import { IncidentsScreen } from "@/features/incidents/IncidentsScreen";

export const metadata = { title: "Incidents" };

export default function IncidentsPage() {
  return (
    <Suspense>
      <IncidentsScreen />
    </Suspense>
  );
}
