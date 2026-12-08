"use client";

import {
  ArrowRightLeft,
  CircleCheck,
  ChevronRight,
  CircleX,
  Pencil,
  ShieldCheck,
  Store,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from "react";
import { toast } from "sonner";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";
import { Switch } from "@/components/ui/Switch";
import {
  aggregatorIds,
  aggregators,
  assignees,
  people,
  scenarioAggregator,
} from "@/data/fixtures";
import { MAX_TEXT } from "@/data/commands";
import { customerAck, customerFixed } from "@/data/customerMessages";
import { listingToPause } from "@/data/listing";
import { caseGroup, stageAt } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case, OwnerKind } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { isTypingTarget, shortcutKey } from "@/lib/keys";
import { useDemo, whenApplied, type ActionResult } from "@/store/demo";
import { ListingNote } from "./ListingNote";

type Mode = "idle" | "edit" | "reject" | "reassign";

/** How long a first press of A waits for the second before it lapses. */
const ARM_MS = 4000;

/** The Soob team a Soob-owned case is routed to on approval. */
function soobTeam(kase: Case) {
  return kase.scenarioId === 1 ? "payments" : "platform";
}

/**
 * Whether an action is still waiting for the server, and `track` to follow one. Locally an action
 * is applied at once, so nothing is ever pending.
 */
function usePending() {
  const [pending, setPending] = useState(false);
  const track = (result: ActionResult) => {
    if (result) {
      setPending(true);
      void result.finally(() => setPending(false));
    }
    return result;
  };
  return [pending, track] as const;
}

/** L2's decision. Nothing reaches an owner or a customer until a person approves here. */
export function ActionRail({
  data,
  kase,
  now,
}: {
  data: DemoData;
  kase: Case;
  now: number;
}) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const [mode, setMode] = useState<Mode>("idle");
  // A keyboard approval takes two presses of A, so one stray key can't send a case out.
  const [armed, setArmed] = useState(false);
  const approve = useDemo((s) => s.approve);
  const markFixed = useDemo((s) => s.markFixed);
  const shortcuts = useDemo((s) => s.shortcuts);
  // A second press while the server decides would only come back as a conflict.
  const [approving, trackApprove] = usePending();
  const [fixing, trackFix] = usePending();
  const editRef = useRef<HTMLButtonElement>(null);
  const rejectRef = useRef<HTMLButtonElement>(null);
  const reassignRef = useRef<HTMLButtonElement>(null);
  const previewId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const outcomeRef = useRef<HTMLHeadingElement>(null);
  const shownStage = useRef<string | null>(null);
  const stage = stageAt(kase, now);
  const group = caseGroup(data, kase);
  const { verdict } = kase;
  const aggregator = verdict.aggregatorId
    ? aggregators[verdict.aggregatorId]
    : undefined;
  const ownerName =
    verdict.owner === "soob"
      ? tc("owner.soob")
      : verdict.owner === "customer"
        ? tc("owner.customer")
        : aggregator
          ? l(aggregator.name)
          : tc("owner.aggregator");
  const customers = tc("customers", { count: group.length });
  const deciding = stage === "review";
  const canApprove =
    deciding &&
    verdict.owner !== "unknown" &&
    (verdict.owner === "soob" ||
      verdict.owner === "customer" ||
      aggregator !== undefined);
  // Approving also takes a failing product off sale; the reviewer should know before pressing.
  const toPause = canApprove ? listingToPause(data, kase) : undefined;

  const doApprove = () => {
    if (!canApprove || approving) return;
    const message =
      verdict.owner === "customer"
        ? t("toast.approvedCustomer")
        : t("toast.approved", { owner: ownerName });
    whenApplied(trackApprove(approve(kase.id)), () => toast.success(message));
  };

  // Closing a panel puts focus back on the button that opened it, so the reviewer keeps their place.
  const close = () => {
    const opener = {
      idle: null,
      edit: editRef,
      reject: rejectRef,
      reassign: reassignRef,
    }[mode]?.current;
    setMode("idle");
    opener?.focus();
  };

  // A decision unmounts the buttons that had focus. Hand focus to the outcome, unless the reviewer
  // has already moved on to the queue.
  useEffect(() => {
    const previous = shownStage.current;
    shownStage.current = stage;
    if (previous === null || previous === stage) return;
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      sectionRef.current?.contains(active)
    )
      outcomeRef.current?.focus();
  }, [stage]);

  useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(false), ARM_MS);
    return () => window.clearTimeout(id);
  }, [armed]);

  // Shortcuts mirror the buttons: Reassign works while L1 investigates, the rest once it is done.
  // A held key repeats; only a fresh press counts, so holding A can never approve.
  useEffect(() => {
    if (!deciding && stage !== "investigating") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        setArmed(false);
        const target = e.target instanceof Node ? e.target : null;
        if (
          mode !== "idle" &&
          (target === document.body || sectionRef.current?.contains(target))
        )
          close();
        return;
      }
      if (e.repeat || !shortcuts || isTypingTarget(e.target)) return;
      const key = shortcutKey(e);
      if (key === "a" && deciding) {
        if (armed) {
          setArmed(false);
          doApprove();
        } else if (canApprove && !approving) setArmed(true);
      } else if (key === "g" || ((key === "e" || key === "r") && deciding)) {
        setArmed(false);
        setMode(key === "e" ? "edit" : key === "r" ? "reject" : "reassign");
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const team = people[soobTeam(kase)];

  return (
    <section
      ref={sectionRef}
      aria-labelledby="decision-heading"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="space-y-5 px-6 pt-8 pb-6">
        <h2
          id="decision-heading"
          className="text-sm font-medium text-fg-subtle"
        >
          {t("actions.heading")}
        </h2>

        {(stage === "review" || stage === "investigating") && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <Button
                variant="primary"
                size="lg"
                disabled={!canApprove || approving}
                onClick={doApprove}
                aria-keyshortcuts={shortcuts ? "a" : undefined}
                className={cn("w-full", armed && "shadow-armed")}
              >
                <CircleCheck aria-hidden="true" />
                {t("actions.approve")}
                {shortcuts && (
                  <Kbd
                    aria-hidden="true"
                    className={cn(
                      "ms-auto",
                      armed
                        ? "bg-on-accent text-accent"
                        : "bg-black/30 text-on-accent",
                    )}
                  >
                    A
                  </Kbd>
                )}
              </Button>
              <p
                role="status"
                className={
                  armed ? "text-sm font-medium text-accent-fg" : "sr-only"
                }
              >
                {armed ? t("actions.armed") : ""}
              </p>
              <p
                className={cn(
                  "text-sm leading-relaxed text-pretty",
                  canApprove ? "text-fg-muted" : "font-medium text-warning-fg",
                )}
              >
                {stage === "investigating"
                  ? t("actions.investigatingNote")
                  : !canApprove
                    ? t("actions.blocked")
                    : verdict.owner === "soob"
                      ? t("actions.approveSoob", {
                          team: team ? l(team.name) : tc("owner.soob"),
                          customers,
                        })
                      : verdict.owner === "customer"
                        ? t("actions.approveCustomer", { customers })
                        : t("actions.approveAggregator", {
                            owner: ownerName,
                            customers,
                          })}
              </p>
              {toPause && (
                <p className="flex items-start gap-1.5 text-sm leading-relaxed text-fg-muted">
                  <Store
                    aria-hidden="true"
                    className="mt-1 size-3.5 shrink-0"
                  />
                  <span className="text-pretty">
                    {t("listing.approveNote", { product: l(toPause.product) })}
                  </span>
                </p>
              )}
              <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
                <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="text-pretty">{t("actions.gate")}</span>
              </p>
            </div>
            {canApprove && (
              <details className="group/fold rounded-xl bg-sunk">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-fg-subtle transition-transform group-open/fold:rotate-90 rtl:-scale-x-100 rtl:group-open/fold:-rotate-90"
                  />
                  <span id={previewId}>{t("actions.preview")}</span>
                </summary>
                <figure
                  aria-labelledby={previewId}
                  className="space-y-3 px-3.5 pt-1 pb-3.5"
                >
                  <PreviewLine label={t("actions.previewNow")}>
                    {l(customerAck(kase))}
                  </PreviewLine>
                  <PreviewLine label={t("actions.previewFixed")}>
                    {l(customerFixed(kase))}
                  </PreviewLine>
                  <p className="text-xs text-fg-subtle">
                    {t("actions.previewNote")}
                  </p>
                </figure>
              </details>
            )}
            <div className="space-y-0.5">
              <ModeButton
                ref={editRef}
                active={mode === "edit"}
                disabled={!deciding}
                onClick={() => setMode(mode === "edit" ? "idle" : "edit")}
                icon={<Pencil />}
                shortcut={shortcuts ? "E" : undefined}
              >
                {t("actions.edit")}
              </ModeButton>
              <ModeButton
                ref={rejectRef}
                active={mode === "reject"}
                disabled={!deciding}
                onClick={() => setMode(mode === "reject" ? "idle" : "reject")}
                icon={<CircleX />}
                shortcut={shortcuts ? "R" : undefined}
              >
                {t("actions.reject")}
              </ModeButton>
              <ModeButton
                ref={reassignRef}
                active={mode === "reassign"}
                onClick={() =>
                  setMode(mode === "reassign" ? "idle" : "reassign")
                }
                icon={<ArrowRightLeft />}
                shortcut={shortcuts ? "G" : undefined}
              >
                {t("actions.reassign")}
              </ModeButton>
            </div>
            <ShortcutsSwitch />
            {mode === "edit" && <EditForm kase={kase} onDone={close} />}
            {mode === "reject" && <RejectForm kase={kase} onDone={close} />}
            {mode === "reassign" && <ReassignForm kase={kase} onDone={close} />}
          </div>
        )}

        {stage === "with_owner" && (
          <Outcome
            tone="success"
            icon={<CircleCheck />}
            title={t("actions.approvedTitle")}
            focusRef={outcomeRef}
          >
            <p className="flex flex-wrap items-center gap-1.5">
              {t("actions.sentTo")}
              <OwnerChip
                owner={verdict.owner}
                aggregatorId={verdict.aggregatorId}
              />
            </p>
            <p>{t("actions.notified", { customers })}</p>
            <ListingNote data={data} kase={kase} now={now} />
            {(verdict.owner === "soob" || verdict.owner === "customer") && (
              <Button
                size="sm"
                className="mt-1"
                disabled={fixing}
                onClick={() =>
                  whenApplied(trackFix(markFixed(kase.id)), () =>
                    toast.success(t("toast.fixed")),
                  )
                }
              >
                <Wrench aria-hidden="true" />
                {verdict.owner === "customer"
                  ? t("actions.customerFixed")
                  : t("actions.markFixed")}
              </Button>
            )}
            <OutcomeLinks kase={kase} />
          </Outcome>
        )}
        {stage === "fixed" && (
          <Outcome
            tone="success"
            icon={<Wrench />}
            title={t("actions.fixedTitle")}
            focusRef={outcomeRef}
          >
            <p>{t("actions.notified", { customers })}</p>
            <ListingNote data={data} kase={kase} now={now} />
            <OutcomeLinks kase={kase} />
          </Outcome>
        )}
        {stage === "rejected" && (
          <Outcome
            tone="danger"
            icon={<CircleX />}
            title={t("actions.rejectedTitle")}
            focusRef={outcomeRef}
          >
            {kase.actions.findLast((a) => a.kind === "rejected")?.note && (
              <p>
                {t("actions.rejectedBy", {
                  reason: kase.actions.findLast((a) => a.kind === "rejected")!
                    .note!,
                })}
              </p>
            )}
          </Outcome>
        )}
      </div>

      <History kase={kase} />
    </section>
  );
}

function PreviewLine({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-fg-subtle">{label}</p>
      <blockquote className="text-sm text-pretty break-words text-fg">
        {children}
      </blockquote>
    </div>
  );
}

function ModeButton({
  ref,
  active,
  disabled,
  onClick,
  icon,
  shortcut,
  children,
}: {
  ref?: Ref<HTMLButtonElement>;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: ReactNode;
  /** The letter that opens it, or undefined while shortcuts are off. */
  shortcut?: string;
  children: ReactNode;
}) {
  return (
    <Button
      ref={ref}
      variant="ghost"
      aria-expanded={active}
      aria-keyshortcuts={shortcut?.toLowerCase()}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "w-full justify-start gap-2.5 rounded-lg px-3 text-sm",
        active && "bg-accent-soft text-accent-fg",
      )}
    >
      {icon}
      {children}
      {shortcut && (
        <Kbd aria-hidden="true" className="ms-auto text-fg-subtle">
          {shortcut}
        </Kbd>
      )}
    </Button>
  );
}

function Panel({
  onSubmit,
  children,
}: {
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl bg-sunk p-4">
      {children}
    </form>
  );
}

const fieldClass =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg focus-visible:border-accent";

function EditForm({ kase, onDone }: { kase: Case; onDone: () => void }) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const id = useId();
  const edit = useDemo((s) => s.edit);
  const { verdict } = kase;
  const [owner, setOwner] = useState<OwnerKind>(verdict.owner);
  const [aggregatorId, setAggregatorId] = useState(
    verdict.aggregatorId ?? scenarioAggregator[kase.scenarioId],
  );
  const original = l(verdict.description);
  const [description, setDescription] = useState(original);
  const [missing, setMissing] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (owner === "unknown") return;
    const text = description.trim();
    if (!text) {
      setMissing(true);
      return;
    }
    const unchanged =
      owner === verdict.owner &&
      (owner !== "aggregator" || aggregatorId === verdict.aggregatorId) &&
      text === original;
    if (!unchanged) {
      whenApplied(
        edit(kase.id, {
          owner,
          aggregatorId: owner === "aggregator" ? aggregatorId : undefined,
          description: text !== original ? text : undefined,
        }),
        () => toast.success(t("toast.edited")),
      );
    }
    onDone();
  };

  return (
    <Panel onSubmit={submit}>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 text-xs text-fg-muted">
          {t("actions.editOwner")}
        </legend>
        <div className="flex gap-1.5">
          {(["soob", "aggregator", "customer"] as const).map((o) => (
            <label
              key={o}
              className={cn(
                "flex flex-1 cursor-pointer items-center gap-2 rounded-lg border bg-surface px-3 py-2 text-sm",
                owner === o ? "border-accent bg-accent-soft" : "border-line",
              )}
            >
              <input
                type="radio"
                name={`${id}-owner`}
                value={o}
                checked={owner === o}
                // Focus lands on the current owner, or the first choice when L1 couldn't name one.
                autoFocus={owner === o || (owner === "unknown" && o === "soob")}
                onChange={() => setOwner(o)}
                className="accent-accent"
              />
              {tc(`owner.${o}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {owner === "aggregator" && (
        <div className="space-y-1">
          <label htmlFor={`${id}-agg`} className="text-xs text-fg-muted">
            {t("actions.editAggregator")}
          </label>
          <select
            id={`${id}-agg`}
            value={aggregatorId}
            onChange={(e) => setAggregatorId(e.target.value)}
            className={fieldClass}
          >
            {aggregatorIds.map((a) => (
              <option key={a} value={a}>
                {l(aggregators[a].name)}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="space-y-1">
        <label htmlFor={`${id}-desc`} className="text-xs text-fg-muted">
          {t("actions.editDescription")}
        </label>
        <textarea
          id={`${id}-desc`}
          maxLength={MAX_TEXT}
          rows={4}
          value={description}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-desc-err` : undefined}
          onChange={(e) => {
            setDescription(e.target.value);
            if (e.target.value.trim()) setMissing(false);
          }}
          className={cn(fieldClass, "resize-y", missing && "border-danger")}
        />
        {missing && (
          <p
            id={`${id}-desc-err`}
            role="alert"
            className="text-sm text-danger-fg"
          >
            {t("actions.descriptionRequired")}
          </p>
        )}
      </div>
      <FormActions
        onCancel={onDone}
        submit={t("actions.save")}
        disabled={owner === "unknown"}
      />
    </Panel>
  );
}

function RejectForm({ kase, onDone }: { kase: Case; onDone: () => void }) {
  const t = useT("console");
  const id = useId();
  const reject = useDemo((s) => s.reject);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError(true);
      return;
    }
    whenApplied(reject(kase.id, reason.trim()), () =>
      toast(t("toast.rejected")),
    );
    onDone();
  };

  return (
    <Panel onSubmit={submit}>
      <div className="space-y-1">
        <label htmlFor={`${id}-reason`} className="text-xs text-fg-muted">
          {t("actions.rejectReason")}
        </label>
        <textarea
          id={`${id}-reason`}
          maxLength={MAX_TEXT}
          rows={3}
          autoFocus
          value={reason}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          placeholder={t("actions.rejectPlaceholder")}
          onChange={(e) => {
            setReason(e.target.value);
            if (e.target.value.trim()) setError(false);
          }}
          className={cn(fieldClass, "resize-y", error && "border-danger")}
        />
        {error && (
          <p id={`${id}-err`} role="alert" className="text-sm text-danger-fg">
            {t("actions.reasonRequired")}
          </p>
        )}
      </div>
      <FormActions
        onCancel={onDone}
        submit={t("actions.rejectConfirm")}
        danger
      />
    </Panel>
  );
}

function ReassignForm({ kase, onDone }: { kase: Case; onDone: () => void }) {
  const t = useT("console");
  const l = useL();
  const id = useId();
  const reassign = useDemo((s) => s.reassign);
  const others = assignees.filter((a) => a !== kase.assignee);
  const [to, setTo] = useState<string>(others[0]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const message = t("toast.reassigned", { name: l(people[to].name) });
    whenApplied(reassign(kase.id, to), () => toast(message));
    onDone();
  };

  return (
    <Panel onSubmit={submit}>
      <div className="space-y-1">
        <label htmlFor={`${id}-to`} className="text-xs text-fg-muted">
          {t("actions.reassignTo")}
        </label>
        <select
          id={`${id}-to`}
          value={to}
          autoFocus
          onChange={(e) => setTo(e.target.value)}
          className={fieldClass}
        >
          {others.map((a) => (
            <option key={a} value={a}>
              {l(people[a].name)}
            </option>
          ))}
        </select>
      </div>
      <FormActions onCancel={onDone} submit={t("actions.reassignConfirm")} />
    </Panel>
  );
}

function FormActions({
  onCancel,
  submit,
  danger,
  disabled,
}: {
  onCancel: () => void;
  submit: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  const tc = useT("common");
  return (
    <div className="flex justify-end gap-1.5">
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {tc("actions.cancel")}
      </Button>
      <Button
        type="submit"
        size="sm"
        variant={danger ? "danger" : "primary"}
        disabled={disabled}
      >
        {submit}
      </Button>
    </div>
  );
}

function Outcome({
  tone,
  icon,
  title,
  focusRef,
  children,
}: {
  tone: "success" | "danger";
  icon: ReactNode;
  title: string;
  focusRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        "space-y-2 rounded-xl p-4 text-sm",
        tone === "success" ? "bg-success-soft" : "bg-danger-soft",
      )}
    >
      <h3
        ref={focusRef}
        tabIndex={-1}
        className={cn(
          "flex items-center gap-2 font-semibold [&_svg]:size-4",
          tone === "success" ? "text-success-fg" : "text-danger-fg",
        )}
      >
        {icon}
        {title}
      </h3>
      <div className="space-y-1.5 text-fg">{children}</div>
    </div>
  );
}

function OutcomeLinks({ kase }: { kase: Case }) {
  const t = useT("console");
  const { locale } = useLocale();
  return (
    <div className="flex flex-col gap-1 pt-1">
      {kase.incidentId && (
        <Link
          href={`/${locale}/incidents/${kase.incidentId}`}
          className="font-medium text-accent-fg hover:underline"
        >
          {t("actions.openIncident")}
        </Link>
      )}
    </div>
  );
}

/** Turns the letter shortcuts off, for speech input and anyone they get in the way of. */
function ShortcutsSwitch() {
  const t = useT("console");
  const on = useDemo((s) => s.shortcuts);
  const setOn = useDemo((s) => s.setShortcuts);
  return (
    <div className="flex items-center justify-between gap-2 px-3 text-xs text-fg-subtle">
      <span aria-hidden="true">{t("actions.shortcutsToggle")}</span>
      <Switch
        checked={on}
        onChange={setOn}
        label={t("actions.shortcutsToggle")}
      />
    </div>
  );
}

function History({ kase }: { kase: Case }) {
  const t = useT("console");
  const l = useL();
  const actions = [...kase.actions].reverse();
  const headingId = useId();
  return (
    <div className="mt-auto border-t border-line px-6 py-5">
      <h3 id={headingId} className="text-sm font-medium text-fg-subtle">
        {t("actions.history")}
      </h3>
      {actions.length === 0 ? (
        <p className="mt-2 text-sm text-fg-subtle">{t("actions.noHistory")}</p>
      ) : (
        <ol aria-labelledby={headingId} className="mt-3 space-y-3">
          {actions.map((a, i) => (
            <li key={`${a.kind}-${a.at}-${i}`} className="space-y-0.5">
              <p className="text-sm text-fg">
                {a.kind === "covered" && a.note
                  ? t("actions.coveredBy", { incident: a.note })
                  : t(`kind.${a.kind}`)}
                {a.kind === "reassigned" && a.note && people[a.note] && (
                  <span className="font-normal text-fg-muted">
                    {" "}
                    → {l(people[a.note].name)}
                  </span>
                )}
              </p>
              <HumanStamp by={a.by} at={a.at} />
              {a.kind === "rejected" && a.note && (
                <p className="text-sm text-fg-muted">“{a.note}”</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
