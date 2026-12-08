import { Suspense } from "react";
import { DemoStage } from "@/features/demo/DemoStage";
import { pageTitle } from "@/i18n/pageTitle";

export const generateMetadata = pageTitle("demo");

/** The demo stage: the pitch's nine frames on one 1920 × 1080 artboard, driven by the clicker. */
export default function DemoPage() {
  return (
    <Suspense>
      <DemoStage />
    </Suspense>
  );
}
