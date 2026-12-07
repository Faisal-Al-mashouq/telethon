import { Suspense } from "react";
import { AgentsScreen } from "@/features/agents/AgentsScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("agents");

export default function AgentsPage() {
  return (
    <Suspense>
      <AgentsScreen />
    </Suspense>
  );
}
