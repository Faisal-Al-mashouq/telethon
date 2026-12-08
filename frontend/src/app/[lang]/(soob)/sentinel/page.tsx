import { Suspense } from "react";
import { SentinelScreen } from "@/features/sentinel/SentinelScreen";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("sentinel");

export default function SentinelPage() {
  return (
    <Suspense>
      <SentinelScreen />
    </Suspense>
  );
}
