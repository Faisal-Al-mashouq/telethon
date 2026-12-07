// The listing pause: when one aggregator's product is proven broken, Soob stops selling that one
// product, and puts it back on sale only when an install proves the fix. Pure, read-side only:
// derived from the demo state and the clock, so nothing here is stored.

import { scenarios } from "./scenarios";
import { caseGroup } from "./selectors";
import type { DemoData } from "./state";
import type { Case, Localized } from "./types";

/**
 * How long after the fix the first confirmed install lands. Simulated: the engine has no
 * install event, and the screens say so.
 */
export const INSTALL_CONFIRM_SECONDS = 20;

/** An aggregator passing under this share of a step that works elsewhere has a broken product. */
const PAUSE_BELOW_RATE = 0.5;

export type ListingStatus = "paused" | "verifying" | "on_sale";

/** One product at one aggregator: never the aggregator's whole catalogue. */
export interface Listing {
  aggregatorId: string;
  product: Localized;
}

export interface ListingPause extends Listing {
  status: ListingStatus;
  /** When the reviewer approved the case to the aggregator. */
  pausedAt: number;
  /** When the aggregator posted its fix. Its word alone does not reopen the listing. */
  fixPostedAt?: number;
  /** When the first confirmed install put it back on sale. */
  reopenedAt?: number;
}

/** The listing that approving this case would pause, if any. */
export function listingToPause(d: DemoData, kase: Case): Listing | undefined {
  const lead = caseGroup(d, kase)[0];
  const { owner, aggregatorId } = lead.verdict;
  if (owner !== "aggregator" || !aggregatorId) return undefined;
  const own = scenarios[lead.scenarioId].evidence.peers?.rows.find(
    (row) => row.aggregatorId === aggregatorId,
  );
  const failing =
    own !== undefined && own.total > 0 && own.ok / own.total < PAUSE_BELOW_RATE;
  const order = d.orders[lead.orderId];
  if (!failing || !order) return undefined;
  return { aggregatorId, product: order.product };
}

/** The pause this case's approval put on a listing, and where it stands at `now`. */
export function listingPause(
  d: DemoData,
  kase: Case,
  now: number,
): ListingPause | undefined {
  const ac = kase.aggregatorCaseId
    ? d.aggregatorCases[kase.aggregatorCaseId]
    : undefined;
  const listing = ac && listingToPause(d, kase);
  if (!ac || !listing) return undefined;
  const paused = { ...listing, pausedAt: ac.sentAt };
  if (ac.status !== "fixed" || ac.stoppedAt === undefined)
    return { ...paused, status: "paused" };
  const fixPostedAt = ac.stoppedAt;
  const reopenedAt = fixPostedAt + INSTALL_CONFIRM_SECONDS * 1000;
  return now < reopenedAt
    ? { ...paused, status: "verifying", fixPostedAt }
    : { ...paused, status: "on_sale", fixPostedAt, reopenedAt };
}
