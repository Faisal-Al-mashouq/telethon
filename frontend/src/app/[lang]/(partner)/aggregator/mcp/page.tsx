import { Suspense } from "react";
import { McpScreen } from "@/features/aggregator/McpScreen";

export const metadata = { title: "MCP agent" };

export default function AggregatorMcpPage() {
  return (
    <Suspense>
      <McpScreen />
    </Suspense>
  );
}
