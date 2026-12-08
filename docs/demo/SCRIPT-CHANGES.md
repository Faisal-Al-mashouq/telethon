# Pitch and runbook wording changes from the Sentinel history build (builder B)

Confidential, team only. Branch `ajlan/demo-ready`, builder B commits `1cfbdf3`…(see `git log`).
For the pitch-script owner: what now reads differently on screen, where the old words are quoted,
and the line to use instead. **No number in the pitch moves**: 312, 1,733, 18.0 % vs 2.0 %, the
200 cap, 309 verified + 3 to a person, tiles **312 · 0 · 0 · 309 · SAR 2,036** (SAR 6.59, the deck value and the backend default), the full
script's 761 · 0 · 0 · 751 · SAR 4,949, 37, 412, 405, 7, 92 %, Nova 0 of 23, A A, ~17 s Nova fix.

## 1. On-screen labels that changed

| # | Where on screen | Before | Now | Quoted in | Action |
|---|---|---|---|---|---|
| 1 | Sentinel header (LiveBadge) | "12,000 subscribers watched" | "12,000 pilot lines watched" (AR «12,000 خط ضمن التجربة تحت المراقبة») and a new **Synthetic replay** chip (AR «إعادة تشغيل اصطناعية») | PITCH-SCRIPT 2:40 on-screen column, QA-PREP line 103 | Update the on-screen column. The spoken "Twelve thousand synthetic subscribers" can stay |
| 2 | Overview, Sentinel lane (idle) | "All clear · 12,000 lines watched" | "All clear · 12,000 pilot lines watched" | OVERVIEW.md wireframe | Update the wireframe text |
| 3 | Sentinel idle right column | Big card "All clear. 12,000 subscribers watched, 0 pre-cases." | One line "All clear today · 0 pre-cases open", then **Caught and fixed earlier · last 7 days** [Sample]: 8 incidents · 210 customers affected · 204 fixed and verified · 6 to a person · median detection 0.5 s · SAR 2,167 value protected, a 7-day bar trend and 8 rows (Yesterday … 7 days ago) | PITCH-SCRIPT 2:40, DEMO-RUNBOOK 4.1 row 0:00 (updated) | Optional new spoken line at 2:40 (below) |
| 4 | Sentinel tiles | six tiles | same six, same values, eyebrow **Today · live** (AR «اليوم · مباشر») above them | DEMO-RUNBOOK 4.1 (updated) | None |
| 5 | eSIM incident title | "eSIM downloads failing on Pixel 9a (A15-2412) with vendor B profiles" | "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles" | PITCH-SCRIPT 2:48 (screen **and** spoken), DEMO-RUNBOOK 4.1 (updated), QA-PREP 85–86, deck slide 10 crop `crop-sentinel-ar-attribution.png`, SCREENSHOT-MAP line 18 | Change the spoken line (below); re-capture the slide 10 crop |
| 6 | eSIM cohort row and ticker | "Pixel 9a · A15-2412 · vendor B"; ticker "… · eSIM B" | "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B"; ticker "Galaxy A56 5G · A566BXXS6CZK2 · pool B". Other fleet labels: iPhone 17 (iOS 27.1/27.2), iPhone 16 (iOS 26.6/27.1), Galaxy S25 (One UI 8.5), Galaxy A36 5G (One UI 8.0/8.5), Redmi Note 15 Pro (HyperOS 2.0/3.0) | as row 5 | As row 5 |
| 7 | Linked change | "Nova Mobile changed the SM-DP+ profile template for vendor B eSIMs · 5m before", id `chg_nova_smdp_77` | "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B · 5m before", id **`NM-CHG-0877`** | DEMO-RUNBOOK 4.1 (updated), QA-PREP 85 ("its vendor B template change") | QA-PREP 85: "its pool B template change (NM-ESIM-T17 to T18)" |
| 8 | Sentinel SMS preview (Customer messages) | Saudi-dialect body, no sender | Formal MSA, signed by the line's brand: «عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ ••31، وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل»; English ends "– Nova Mobile". Header per message: "From: NovaMobile · 2 SMS parts · AR" (English: 3 parts, because "••" isn't GSM-7). The "if we can't confirm" ETA is rounded up to :00 or :30 | PITCH-SCRIPT 3:18 (messages on screen), DEMO-RUNBOOK 4.1 (updated) | None spoken; re-capture any screenshot of the messages |
| 9 | Payment incident (Q&A, 4.3) | "Payments captured on gateway route B, but no order created"; ticker `gw-route-A/C` | "Card payments via PSP-2 captured, no order created"; ticker routes `mada · PSP-1`, `Card · PSP-2` (planted), `Apple Pay · PSP-1`; cohort rows name the routes the same way | DEMO-RUNBOOK 4.3 (updated), QA-PREP | Q&A wording: "card payments through PSP-2" |
| 10 | Payment deploy (Q&A, S-4) | "soob-orders deployed version 2026.12.09-1" | "soob-orders 2026.12.&lt;dd&gt;-r3 (build 4127) deployed", dd = the inject day in Riyadh | DEMO-RUNBOOK 4.3 (updated) | None |
| 11 | Arabic agreement (S-6) | «312 عميل …», «ما انشأ طلب خلال 60 ثانية», «متصل 7 أيام، 0 جلسات بيانات» | «312 عميلًا …», «لم يُنشأ طلب خلال 60 ثانية», «متصل 7 أيام، ولا توجد أي جلسة بيانات»; silent title «يدفعون مقابل البيانات ولا توجد أي جلسة بيانات …» | AR screenshots only | Re-capture AR crops if any show these |
| 12 | Arabic money labels | «… ريال» in the value tile hint, the credit lines and PB-08 | «… ر.س» (spec §2.2: no «ريال» in UI labels) | AR screenshots only | None |
| 13 | Incidents page | relay incidents only; big empty card when there are none | + **Found by Sentinel · last 7 days** [Sample] with the 8 rows and an "Open Sentinel" link; the empty state is one line. Relay and Sentinel customer counts are never added together | none | Optional talking point (below) |
| 14 | Silent incident (S-8, not built) | "…on Data-XL lines with apn-v14" | unchanged | DEMO-RUNBOOK 4.3 | None; S-8 was left out on purpose (its amounts tuple would change the RNG draws) |

## 2. Spoken lines

- **2:48 (required, row 5)**: "One group fails: Galaxy A56 phones on Nova's pool B profiles, eighteen
  percent against two, right after Nova changed its template. Sentinel names Nova." Same length as
  before. Don't read the build number aloud.
- **2:40 (optional, row 3)**, to use the new history: "Zero pre-cases right now. This week it already
  caught eight faults like this, 210 customers, before most of them noticed." Say "sample week" if
  asked: the panel is marked **Sample** and its tooltip says it is seeded and never added to today's
  tiles.
- **Q&A, Incidents (optional, row 13)**: "Sentinel's own week sits under the relay's incidents, so a
  supervisor sees both: what customers reported, and what was found before anyone called."

## 3. Runbook and docs already updated in this build

- `docs/sentinel/DEMO-RUNBOOK.md` §3 step 3, §4.1 rows 0:00, 0:08, 0:40 and the messages note, §4.3
  rows 0:08 and 0:54 and the closing note: labels only, numbers unchanged.
- `docs/sentinel/DESIGN.md`: label mentions (fleet, pool, routes, change id, all-clear wording).

## 4. Follow-ups for other owners

- **Deck**: re-capture slide 10 (B2) `crop-sentinel-ar-attribution.png` and SCREENSHOT-MAP line 18
  (row 5–7), rerun `work/make_crops.py` and `work/rebuild.ps1`; re-record the backup video after the
  final build.
- **QA-PREP**: lines 85–86 (rows 5–7), 103 (row 1), the payment Q&A (row 9).
- **Builder A / stage fallback** (`features/demo/stagedSentinel.ts`): the live Arabic SMS is now
  «… وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل» (no «بنجاح»: that word made it
  3 SMS parts instead of 2); copy it so the staged phone banner matches the live one. The change id
  is `NM-CHG-0877` (the spec's `NM-CHG-2026-0877` trips the backend's phone-number guard on
  7+ digits in a row). Cohort and linked-change strings match DEMO-FLOW §3.6.
