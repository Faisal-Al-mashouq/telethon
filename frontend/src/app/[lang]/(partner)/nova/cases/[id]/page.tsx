import { Suspense } from "react";
import { AggregatorCaseScreen } from "@/features/aggregator/AggregatorCaseScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("aggregatorCase");

// Case ids are created live in the browser demo, so they can't be listed at build time.
export const dynamicParams = true;

export default async function AggregatorCasePage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense>
      <AggregatorCaseScreen id={decodeURIComponent(id)} />
    </Suspense>
  );
}
