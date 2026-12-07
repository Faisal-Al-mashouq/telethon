import { Suspense } from "react";
import { McpScreen } from "@/features/aggregator/McpScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("mcp");

export default function AggregatorMcpPage() {
  return (
    <Suspense>
      <McpScreen />
    </Suspense>
  );
}
