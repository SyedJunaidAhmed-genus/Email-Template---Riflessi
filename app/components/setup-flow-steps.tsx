import { useRef, useState, type ReactNode } from "react";
import { Form } from "react-router";
import { editorGame, GAME_IDS } from "@email-popup/games";
import type { PopupDocument } from "@email-popup/schema";
import {
  COMPLIANCE_CONFIRM_LABEL,
  smsPublishBlocked,
  type LegalSettings,
} from "../lib/compliance";
import { polarisChecked, polarisString } from "../lib/polaris-field";
import { UNIQUE_TRADEOFF, type RewardRecord } from "../lib/rewards";
import {
  applySetupCollection,
  applySetupFirstStep,
  patchQuizDraft,
  patchSetupGameOptionLabels,
  readQuizDraft,
  readSetupFirstStep,
  readSetupGameOptions,
  sameSetupFirstStep,
  SETUP_QUICK_TRIGGERS,
  SETUP_STEP_LABELS,
  SETUP_STEPS,
  triggerSummary,
  type SetupFirstStep,
  type SetupGameOptions,
  type SetupQuizDraft,
  type SetupStep,
} from "../lib/setup-document";
import {
  defaultTrigger,
  TRIGGER_KINDS,
  TRIGGER_LABELS,
  type Trigger,
} from "../lib/triggers";

export function ChoiceCard({
  selected,
  title,
  help,
  badge,
  children,
  onClick,
}: {
  selected: boolean;
  title: string;
  help?: string;
  badge?: string | null;
  children?: ReactNode;
  onClick: () => void;
}) {
  return (
    <s-box padding="base" border="base" borderRadius="base" background={selected ? "subdued" : undefined}>
      <s-stack direction="block" gap="small">
        <s-stack direction="inline" gap="base" justifyContent="space-between" alignItems="center">
          <s-stack direction="inline" gap="small" alignItems="center">
            <s-button type="button" variant={selected ? "primary" : "secondary"} onClick={onClick}>
              {title}
            </s-button>
            {badge ? <s-badge tone="info">{badge}</s-badge> : null}
          </s-stack>
          {selected ? <s-text>{"\u2713"}</s-text> : null}
        </s-stack>
        {help ? <s-text color="subdued">{help}</s-text> : null}
        {selected ? children : null}
      </s-stack>
    </s-box>
  );
}

export function SetupStepper({
  current,
  campaignId,
}: {
  current: SetupStep;
  campaignId?: string | null;
}) {
  const index = SETUP_STEPS.indexOf(current);
  const last = SETUP_STEPS.length - 1;
  return (
    <nav aria-label="Create popup">
      <ol
        style={{
          display: "flex",
          alignItems: "flex-start",
          listStyle: "none",
          margin: 0,
          padding: "8px 0 4px",
          gap: 0,
          overflowX: "auto",
        }}
      >
        {SETUP_STEPS.map((step, stepIndex) => {
          const done = stepIndex < index;
          const active = stepIndex === index;
          const fill = done || active ? "var(--p-color-bg-fill-inverse)" : "transparent";
          const ink = done || active ? "var(--p-color-text-inverse)" : "var(--p-color-text-secondary)";
          const line = stepIndex <= index ? "var(--p-color-bg-fill-inverse)" : "var(--p-color-border)";
          const href =
            campaignId && step !== "template" && stepIndex <= index
              ? `/app/setup?campaign=${campaignId}&step=${step}`
              : undefined;
          const circle = (
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 999,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 650,
                background: fill,
                color: ink,
                border: `1px solid ${done || active ? fill : "var(--p-color-border)"}`,
                flexShrink: 0,
              }}
            >
              {done ? "\u2713" : stepIndex + 1}
            </span>
          );
          return (
            <li
              key={step}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                flex: "1 1 0",
                minWidth: 72,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", width: "100%" }}>
                <span
                  aria-hidden="true"
                  style={{
                    flex: 1,
                    height: 2,
                    background: stepIndex === 0 ? "transparent" : line,
                  }}
                />
                {href ? (
                  <s-link href={href}>{circle}</s-link>
                ) : (
                  circle
                )}
                <span
                  aria-hidden="true"
                  style={{
                    flex: 1,
                    height: 2,
                    background: stepIndex === last ? "transparent" : stepIndex < index ? line : "var(--p-color-border)",
                  }}
                />
              </div>
              <s-text color={active || done ? undefined : "subdued"}>{SETUP_STEP_LABELS[step]}</s-text>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function setupFirstStepOptions(): Array<{
  choice: SetupFirstStep;
  title: string;
  description: string;
  badge: string | null;
}> {
  return [
    {
      choice: { kind: "quiz" },
      title: "Quiz",
      description: "One question, then email. Collects a zero-party answer.",
      badge: "Highest signup rate",
    },
    ...GAME_IDS.map((gameId) => {
      const meta = editorGame(gameId)?.meta;
      return {
        choice: { kind: "game" as const, gameId },
        title: meta?.name || gameId,
        description: meta?.description || "A game, then email.",
        badge: gameId === "spin_wheel" ? "Most popular" : null,
      };
    }),
    {
      choice: { kind: "email" },
      title: "Email",
      description: "Email then reward. No game or quiz first.",
      badge: "Fastest to set up",
    },
  ];
}

export function FirstStepPanel({
  document: doc,
  onChange,
}: {
  document: PopupDocument;
  onChange: (doc: PopupDocument) => void;
}) {
  const current = readSetupFirstStep(doc);
  const quiz = readQuizDraft(doc);
  const gameOptions = readSetupGameOptions(doc);

  const select = (choice: SetupFirstStep) => {
    onChange(applySetupFirstStep(doc, choice));
  };

  const updateQuiz = (draft: SetupQuizDraft) => {
    onChange(patchQuizDraft(doc, draft));
  };

  return (
    <s-section heading="Select a first step">
      <s-paragraph color="subdued">
        This is the first screen visitors see. Games and the quiz come from this app, not a copied
        gallery.
      </s-paragraph>
      <s-stack direction="block" gap="small">
        {setupFirstStepOptions().map((option) => {
          const selected = sameSetupFirstStep(current, option.choice);
          return (
            <ChoiceCard
              key={option.choice.kind === "game" ? option.choice.gameId : option.choice.kind}
              selected={selected}
              title={option.title}
              help={option.description}
              badge={option.badge}
              onClick={() => select(option.choice)}
            >
              {selected && option.choice.kind === "quiz" && quiz ? (
                <QuizEditor draft={quiz} onChange={updateQuiz} />
              ) : null}
              {selected && option.choice.kind === "game" && gameOptions ? (
                <GameOptionsEditor
                  options={gameOptions}
                  onChange={(items) => onChange(patchSetupGameOptionLabels(doc, items))}
                />
              ) : null}
            </ChoiceCard>
          );
        })}
      </s-stack>
    </s-section>
  );
}

function QuizEditor({
  draft,
  onChange,
}: {
  draft: SetupQuizDraft;
  onChange: (draft: SetupQuizDraft) => void;
}) {
  return (
    <s-stack direction="block" gap="small">
      <s-text-field
        label="Question"
        value={draft.questionText}
        onInput={(event: Event) => onChange({ ...draft, questionText: polarisString(event) })}
      />
      {draft.answers.map((answer, index) => (
        <s-stack key={answer.id} direction="inline" gap="small" alignItems="end">
          <s-text-field
            label={`Answer ${index + 1}`}
            labelAccessibilityVisibility="exclusive"
            value={answer.label}
            onInput={(event: Event) =>
              onChange({
                ...draft,
                answers: draft.answers.map((item) =>
                  item.id === answer.id ? { ...item, label: polarisString(event) } : item,
                ),
              })
            }
          />
          {draft.answers.length > 2 ? (
            <s-button
              type="button"
              tone="critical"
              onClick={() =>
                onChange({
                  ...draft,
                  answers: draft.answers.filter((item) => item.id !== answer.id),
                })
              }
            >
              Remove
            </s-button>
          ) : null}
        </s-stack>
      ))}
      <s-button
        type="button"
        onClick={() =>
          onChange({
            ...draft,
            answers: [...draft.answers, { id: `choice_${Date.now()}`, label: "Answer" }],
          })
        }
      >
        Add answer
      </s-button>
    </s-stack>
  );
}

function GameOptionsEditor({
  options,
  onChange,
}: {
  options: SetupGameOptions;
  onChange: (items: { key: string; label: string }[]) => void;
}) {
  return (
    <s-stack direction="block" gap="small">
      <s-text>{options.fieldLabel}</s-text>
      <s-text color="subdued">
        Every visitor wins the first prize and receives the same offer. Other slices are for show.
        Set that offer on the Reward step, and rename the first prize to match it.
      </s-text>
      {options.items.map((item, index) => (
        <s-stack key={item.key} direction="inline" gap="small" alignItems="end">
          <s-text-field
            label={index === 0 ? "Winning prize" : `${options.fieldLabel} ${index + 1}`}
            labelAccessibilityVisibility="exclusive"
            value={item.label}
            onInput={(event: Event) =>
              onChange(
                options.items.map((row) =>
                  row.key === item.key ? { ...row, label: polarisString(event) } : row,
                ),
              )
            }
          />
          {options.items.length > options.minItems ? (
            <s-button
              type="button"
              tone="critical"
              onClick={() => onChange(options.items.filter((row) => row.key !== item.key))}
            >
              Remove
            </s-button>
          ) : null}
        </s-stack>
      ))}
      {options.items.length < options.maxItems ? (
        <s-button
          type="button"
          onClick={() =>
            onChange([
              ...options.items,
              { key: `o_${Date.now()}`, label: "10% OFF" },
            ])
          }
        >
          Add option
        </s-button>
      ) : null}
    </s-stack>
  );
}

export function CollectionStepPanel({
  document: doc,
  collectEmail,
  collectSms,
  legal,
  campaignId,
  onDocument,
  onCollectEmail,
  onCollectSms,
  onLegal,
}: {
  document: PopupDocument;
  collectEmail: boolean;
  collectSms: boolean;
  legal: LegalSettings;
  campaignId: string;
  onDocument: (doc: PopupDocument) => void;
  onCollectEmail: (value: boolean) => void;
  onCollectSms: (value: boolean) => void;
  onLegal: (value: LegalSettings) => void;
}) {
  const blocked = collectSms ? smsPublishBlocked(legal) : null;
  const setSms = (value: boolean) => {
    onCollectSms(value);
    onDocument(applySetupCollection(doc, value));
  };

  return (
    <s-section heading="Email and phone collection">
      <s-paragraph color="subdued">
        Choose which fields you collect. Legal name, terms, and privacy are shop-wide and also used
        for SMS consent.
      </s-paragraph>
      <s-stack direction="block" gap="small">
        <ChoiceCard
          selected={collectEmail}
          title="Email"
          help="Enter legal info used when displaying email consent text."
          onClick={() => onCollectEmail(!collectEmail)}
        >
          <s-stack direction="block" gap="small">
            <s-text-field
              label="Legal name"
              value={legal.legalName}
              required
              onInput={(event: Event) => onLegal({ ...legal, legalName: polarisString(event) })}
            />
            <s-text-field
              label="Terms of service URL"
              value={legal.termsUrl}
              required
              onInput={(event: Event) => onLegal({ ...legal, termsUrl: polarisString(event) })}
            />
            <s-text-field
              label="Privacy policy URL"
              value={legal.privacyUrl}
              required
              onInput={(event: Event) => onLegal({ ...legal, privacyUrl: polarisString(event) })}
            />
            <Form method="post">
              <input type="hidden" name="intent" value="import_storefront" />
              <input type="hidden" name="campaignId" value={campaignId} />
              <input type="hidden" name="document" value={JSON.stringify(doc)} />
              <input type="hidden" name="collectEmail" value={collectEmail ? "on" : ""} />
              <input type="hidden" name="collectSms" value={collectSms ? "on" : ""} />
              <s-button type="submit">Import from storefront</s-button>
            </Form>
            <s-checkbox
              label={COMPLIANCE_CONFIRM_LABEL}
              checked={legal.complianceConfirmed}
              onChange={(event: Event) =>
                onLegal({ ...legal, complianceConfirmed: polarisChecked(event) })
              }
            />
          </s-stack>
        </ChoiceCard>
        <ChoiceCard
          selected={collectSms}
          title="SMS"
          help="Phone always comes after email, so an abandon still leaves you the email."
          onClick={() => setSms(!collectSms)}
        />
        {blocked ? <s-banner tone="warning">{blocked}</s-banner> : null}
      </s-stack>
    </s-section>
  );
}

export function RewardStepPanel({
  rewards,
  rewardId,
  campaignId,
  busy,
  onRewardId,
}: {
  rewards: RewardRecord[];
  rewardId: string;
  campaignId: string;
  busy: boolean;
  onRewardId: (id: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<RewardRecord["kind"]>("percentage");
  const [codeMode, setCodeMode] = useState<RewardRecord["codeMode"]>("unique");

  const openCreate = () => {
    const modal = document.getElementById("setup-create-reward") as
      | (HTMLElement & { showOverlay?: () => void })
      | null;
    modal?.showOverlay?.();
  };
  const closeCreate = () => {
    const modal = document.getElementById("setup-create-reward") as
      | (HTMLElement & { hideOverlay?: () => void })
      | null;
    modal?.hideOverlay?.();
  };

  return (
    <s-section heading="Configure your offer">
      <s-paragraph color="subdued">
        Offer a reward to customers who sign up. This is the offer everyone receives after the game,
        even when the wheel shows other prizes.
      </s-paragraph>
      <s-stack direction="block" gap="small">
        <s-box padding="base" border="base" borderRadius="base" background={rewardId ? "subdued" : undefined}>
          <s-stack direction="block" gap="small">
            <s-stack direction="inline" gap="base" justifyContent="space-between" alignItems="center">
              <s-heading>Reward</s-heading>
              {rewardId ? <s-text>{"\u2713"}</s-text> : null}
            </s-stack>
            <s-text color="subdued">Choose or create a reward</s-text>
            <s-select
              label="Reward"
              labelAccessibilityVisibility="exclusive"
              value={rewardId}
              onChange={(event: Event) => onRewardId(polarisString(event))}
            >
              <s-option value="">None</s-option>
              {rewards.map((reward) => (
                <s-option key={reward.id} value={reward.id}>
                  {reward.name} ({reward.codeMode})
                </s-option>
              ))}
            </s-select>
            <s-button type="button" variant="primary" onClick={openCreate}>
              Create a reward
            </s-button>
            <s-text color="subdued">{UNIQUE_TRADEOFF}</s-text>
          </s-stack>
        </s-box>
        <ChoiceCard
          selected={!rewardId}
          title="No reward"
          help="Visitors still join the list. You can attach a reward later."
          onClick={() => onRewardId("")}
        />
      </s-stack>
      <s-modal id="setup-create-reward" heading="Create a reward">
        <Form method="post" ref={formRef}>
          <input type="hidden" name="intent" value="saveReward" />
          <input type="hidden" name="campaignId" value={campaignId} />
          <s-stack direction="block" gap="base">
            <s-text-field name="rewardName" label="Name" value="Welcome discount" />
            <s-select
              name="kind"
              label="Kind"
              value={kind}
              onChange={(event: Event) => setKind(polarisString(event) as RewardRecord["kind"])}
            >
              <s-option value="percentage">Percentage</s-option>
              <s-option value="fixed_amount">Fixed amount</s-option>
              <s-option value="free_shipping">Free shipping</s-option>
              <s-option value="message_only">Message only</s-option>
            </s-select>
            {kind === "percentage" || kind === "fixed_amount" ? (
              <s-text-field name="value" label="Value (percent or amount)" value="10" />
            ) : null}
            {kind === "message_only" ? null : (
              <s-select
                name="codeMode"
                label="Code mode"
                value={codeMode}
                onChange={(event: Event) =>
                  setCodeMode(polarisString(event) === "shared" ? "shared" : "unique")
                }
              >
                <s-option value="unique">Unique (one code per subscriber)</s-option>
                <s-option value="shared">Shared (one code for everyone)</s-option>
              </s-select>
            )}
            {kind !== "message_only" && codeMode === "unique" ? (
              <s-text-field name="codePrefix" label="Unique code prefix" value="WELCOME" />
            ) : null}
            {kind !== "message_only" && codeMode === "shared" ? (
              <s-text-field name="sharedCode" label="Shared code" value="" />
            ) : null}
            <s-text color="subdued">{UNIQUE_TRADEOFF}</s-text>
          </s-stack>
        </Form>
        <s-button slot="secondary-actions" onClick={closeCreate}>
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          {...(busy ? { loading: true } : {})}
          onClick={() => formRef.current?.requestSubmit()}
        >
          Create
        </s-button>
      </s-modal>
    </s-section>
  );
}

export function TriggersStepPanel({
  triggers,
  onChange,
}: {
  triggers: Trigger[];
  onChange: (items: Trigger[]) => void;
}) {
  const [extraKind, setExtraKind] = useState<Trigger["kind"]>("idle");
  const extraKinds = TRIGGER_KINDS.filter(
    (kind) => !(SETUP_QUICK_TRIGGERS as readonly string[]).includes(kind),
  );

  const add = (kind: Trigger["kind"]) => {
    onChange([...triggers, defaultTrigger(kind)]);
  };

  const patch = (index: number, next: Trigger) => {
    onChange(triggers.map((item, i) => (i === index ? next : item)));
  };

  return (
    <s-section heading="Triggers">
      <s-paragraph color="subdued">Configure when the popup is shown. Any one firing opens it.</s-paragraph>
      <s-stack direction="block" gap="base">
        {triggers.map((trigger, index) => (
          <s-box key={`${trigger.kind}-${index}`} padding="base" border="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-stack direction="inline" gap="base" justifyContent="space-between" alignItems="center">
                <s-stack direction="block" gap="none">
                  <s-text>{triggerSummary(trigger)}</s-text>
                  <s-text color="subdued">{TRIGGER_LABELS[trigger.kind]}</s-text>
                </s-stack>
                <s-button
                  type="button"
                  tone="critical"
                  onClick={() => onChange(triggers.filter((_, i) => i !== index))}
                >
                  Delete
                </s-button>
              </s-stack>
              {trigger.kind === "time_delay" || trigger.kind === "idle" ? (
                <s-text-field
                  label="Seconds"
                  value={String(trigger.seconds)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, seconds: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "scroll_depth" ? (
                <s-text-field
                  label="Percent"
                  value={String(trigger.percent)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, percent: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "fast_scroll_up" ? (
                <s-text-field
                  label="Min velocity (px/s)"
                  value={String(trigger.minVelocity)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, minVelocity: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "element_click" ? (
                <s-text-field
                  label="CSS selector"
                  value={trigger.selector}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, selector: polarisString(event) })
                  }
                />
              ) : null}
              {trigger.kind === "page_count" ? (
                <s-text-field
                  label="Pages"
                  value={String(trigger.pages)}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, pages: Number(polarisString(event)) })
                  }
                />
              ) : null}
              {trigger.kind === "cart_value" ? (
                <s-stack direction="inline" gap="base" alignItems="end">
                  <s-select
                    label="Cart"
                    value={trigger.comparator}
                    onChange={(event: Event) =>
                      patch(index, {
                        ...trigger,
                        comparator: polarisString(event) === "lte" ? "lte" : "gte",
                      })
                    }
                  >
                    <s-option value="gte">at least</s-option>
                    <s-option value="lte">at most</s-option>
                  </s-select>
                  <s-text-field
                    label="Amount"
                    value={String(trigger.amount)}
                    onInput={(event: Event) =>
                      patch(index, { ...trigger, amount: Number(polarisString(event)) })
                    }
                  />
                </s-stack>
              ) : null}
              {trigger.kind === "custom_event" ? (
                <s-text-field
                  label="Event name"
                  value={trigger.eventName}
                  onInput={(event: Event) =>
                    patch(index, { ...trigger, eventName: polarisString(event) })
                  }
                />
              ) : null}
            </s-stack>
          </s-box>
        ))}
        <s-text color="subdued">Add a trigger</s-text>
        <s-stack direction="inline" gap="small">
          <s-button type="button" onClick={() => add("time_delay")}>
            Time delay
          </s-button>
          <s-button type="button" onClick={() => add("exit_intent")}>
            Exit intent
          </s-button>
          <s-button type="button" onClick={() => add("scroll_depth")}>
            Scroll depth
          </s-button>
        </s-stack>
        <s-stack direction="inline" gap="small" alignItems="end">
          <s-select
            label="Build a trigger"
            value={extraKind}
            onChange={(event: Event) => setExtraKind(polarisString(event) as Trigger["kind"])}
          >
            {extraKinds.map((kind) => (
              <s-option key={kind} value={kind}>
                {TRIGGER_LABELS[kind]}
              </s-option>
            ))}
          </s-select>
          <s-button type="button" onClick={() => add(extraKind)}>
            Add
          </s-button>
        </s-stack>
      </s-stack>
    </s-section>
  );
}
