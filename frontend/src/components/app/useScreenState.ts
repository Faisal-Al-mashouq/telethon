"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDemo } from "@/store/demo";

export type ScreenState = "loading" | "ready" | "empty" | "error";
const forceable = ["loading", "empty", "error"] as const;

/**
 * Loading until the demo data is in the browser. `?state=empty|loading|error` forces a state,
 * so reviewers can see every screen's four states without breaking the data.
 */
export function useScreenState() {
  const ready = useDemo((s) => s.ready);
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const forced = params.get("state");
  const state: ScreenState = (forceable as readonly string[]).includes(
    forced ?? "",
  )
    ? (forced as ScreenState)
    : ready
      ? "ready"
      : "loading";

  const retry = () => {
    const next = new URLSearchParams(params.toString());
    next.delete("state");
    const query = next.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`);
  };

  return { state, retry };
}
