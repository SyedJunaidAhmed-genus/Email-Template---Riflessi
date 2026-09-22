import {
  DEFAULT_THEME_TOKENS,
  type ElementNode,
  type PopupDocument,
  type Step,
  type StepType,
} from "@email-popup/schema";
import type { Trigger } from "./triggers";

export const SKELETON_IDS = [
  "plain_email",
  "email_sms",
  "quiz_email",
  "game_email",
  "game_quiz_email_sms",
  "exit_offer",
] as const;

export type SkeletonId = (typeof SKELETON_IDS)[number];

export type SkeletonMeta = {
  id: SkeletonId;
  name: string;
  description: string;
  collectSms: boolean;
  triggers: Trigger[];
};

export const SKELETONS: SkeletonMeta[] = [
  {
    id: "plain_email",
    name: "Email",
    description: "Email then reward.",
    collectSms: false,
    triggers: [{ kind: "time_delay", seconds: 4, devices: "all" }],
  },
  {
    id: "email_sms",
    name: "Email then SMS",
    description: "Email, then phone, then reward. Phone always comes after email.",
    collectSms: true,
    triggers: [{ kind: "time_delay", seconds: 4, devices: "all" }],
  },
  {
    id: "quiz_email",
    name: "Quiz then email",
    description: "One question, then email, then reward.",
    collectSms: false,
    triggers: [{ kind: "time_delay", seconds: 4, devices: "all" }],
  },
  {
    id: "game_email",
    name: "Game then email",
    description: "A game, then email, then reward.",
    collectSms: false,
    triggers: [{ kind: "time_delay", seconds: 4, devices: "all" }],
  },
  {
    id: "game_quiz_email_sms",
    name: "Game, quiz, email, SMS",
    description: "Game, question, email, phone, then reward.",
    collectSms: true,
    triggers: [{ kind: "time_delay", seconds: 4, devices: "all" }],
  },
  {
    id: "exit_offer",
    name: "Exit offer",
    description: "Email then reward, shown on exit intent.",
    collectSms: false,
    triggers: [{ kind: "exit_intent", devices: "desktop" }],
  },
];

export function isSkeletonId(value: string): value is SkeletonId {
  return (SKELETON_IDS as readonly string[]).includes(value);
}

export function skeletonMeta(id: string): SkeletonMeta | null {
  return SKELETONS.find((item) => item.id === id) ?? null;
}

function ids() {
  let n = 0;
  return () => {
    n += 1;
    return `sk_${n}`;
  };
}

function heading(id: string, content: string): ElementNode {
  return { id, type: "heading1", props: { content, expressionsEnabled: false }, style: {} };
}

function text(id: string, content: string): ElementNode {
  return { id, type: "text", props: { content, expressionsEnabled: false }, style: {} };
}

function dismiss(id: string): ElementNode {
  return {
    id,
    type: "plain_button",
    props: { label: "No thanks" },
    style: {},
    actions: [{ kind: "close" }],
  };
}

function emailForm(next: () => string, submitLabel: string): ElementNode {
  const formId = next();
  return {
    id: formId,
    type: "form",
    props: { id: formId },
    style: {},
    children: [
      {
        id: next(),
        type: "input_email",
        props: { placeholder: "Email address", required: true, errorEmpty: "Required", errorInvalid: "Invalid" },
        style: {},
      },
      { id: next(), type: "submit_button", props: { label: submitLabel, submitsForm: formId }, style: {} },
      dismiss(next()),
    ],
  };
}

function phoneForm(next: () => string): ElementNode {
  const formId = next();
  return {
    id: formId,
    type: "form",
    props: { id: formId },
    style: {},
    children: [
      {
        id: next(),
        type: "input_phone",
        props: {
          placeholder: "Phone number",
          required: true,
          defaultCountry: "US",
          errorEmpty: "Required",
          errorInvalid: "Invalid",
        },
        style: {},
      },
      {
        id: next(),
        type: "consent_block",
        props: { channel: "sms", requireExplicitCheckbox: true },
        style: {},
      },
      { id: next(), type: "submit_button", props: { label: "Text me the code", submitsForm: formId }, style: {} },
      dismiss(next()),
    ],
  };
}

function step(id: string, type: StepType, name: string, content: ElementNode): Step {
  return { id, type, name, content };
}

function shell(next: () => string): ElementNode {
  return {
    id: "shell",
    type: "container",
    props: {},
    style: {},
    children: [{ id: next(), type: "placeholder", props: {}, style: {} }],
  };
}

function documentOf(
  id: string,
  name: string,
  steps: Step[],
): PopupDocument {
  return {
    version: 2,
    id,
    name,
    theme: DEFAULT_THEME_TOKENS,
    shell: shell(() => "ph"),
    steps,
    settings: {
      layout: "modal",
      overlay: { color: "rgba(0,0,0,0.45)", blur: 0 },
      closeButton: { enabled: true, delayMs: 0, position: "top-right" },
      dismissOnOverlayClick: true,
      dismissOnEscape: true,
      floatingButton: { enabled: false, label: "Open", position: "bottom-right" },
      a11yLabel: name,
    },
  };
}

export function skeletonDocument(skeletonId: SkeletonId, documentId: string, name: string): PopupDocument {
  const next = ids();
  const email = () => [
    heading(next(), "Get 10% off your first order"),
    text(next(), "Join the list for new drops and exclusive offers."),
    emailForm(next, "Unlock my discount"),
  ];
  const reward = () => [
    heading(next(), "You're in"),
    text(next(), "Your code is on its way. Check your inbox."),
    dismiss(next()),
  ];

  if (skeletonId === "plain_email" || skeletonId === "exit_offer") {
    return documentOf(documentId, name, [
      step("s_capture", "capture_email", "Email", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: email(),
      }),
      step("s_reward", "reward", "Reward", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: reward(),
      }),
    ]);
  }

  if (skeletonId === "email_sms") {
    return documentOf(documentId, name, [
      step("s_capture", "capture_email", "Email", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: email(),
      }),
      step("s_phone", "capture_phone", "Phone", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: [
          heading(next(), "Want it by text too?"),
          text(next(), "Add your number for order updates and offers. Email is already saved."),
          phoneForm(next),
        ],
      }),
      step("s_reward", "reward", "Reward", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: reward(),
      }),
    ]);
  }

  if (skeletonId === "quiz_email") {
    return documentOf(documentId, name, [
      step("s_question", "question", "Question", {
        id: next(),
        type: "choice_group",
        props: { questionKey: "skin_type", questionText: "What's your skin type?", multiSelect: false },
        style: {},
        children: [
          { id: next(), type: "choice", props: { label: "Dry", value: "dry" }, style: {} },
          { id: next(), type: "choice", props: { label: "Oily", value: "oily" }, style: {} },
          { id: next(), type: "choice", props: { label: "Combination", value: "combo" }, style: {} },
        ],
      }),
      step("s_capture", "capture_email", "Email", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: email(),
      }),
      step("s_reward", "reward", "Reward", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: reward(),
      }),
    ]);
  }

  if (skeletonId === "game_email") {
    return documentOf(documentId, name, [
      step("s_game", "game", "Game", {
        id: next(),
        type: "game",
        props: { gameId: "spin_wheel", config: {} },
        style: {},
      }),
      step("s_capture", "capture_email", "Email", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: email(),
      }),
      step("s_reward", "reward", "Reward", {
        id: next(),
        type: "container",
        props: {},
        style: {},
        children: reward(),
      }),
    ]);
  }

  return documentOf(documentId, name, [
    step("s_game", "game", "Game", {
      id: next(),
      type: "game",
      props: { gameId: "spin_wheel", config: {} },
      style: {},
    }),
    step("s_question", "question", "Question", {
      id: next(),
      type: "choice_group",
      props: { questionKey: "goal", questionText: "What brought you here?", multiSelect: false },
      style: {},
      children: [
        { id: next(), type: "choice", props: { label: "A gift", value: "gift" }, style: {} },
        { id: next(), type: "choice", props: { label: "Something for me", value: "self" }, style: {} },
      ],
    }),
    step("s_capture", "capture_email", "Email", {
      id: next(),
      type: "container",
      props: {},
      style: {},
      children: email(),
    }),
    step("s_phone", "capture_phone", "Phone", {
      id: next(),
      type: "container",
      props: {},
      style: {},
      children: [
        heading(next(), "Want it by text too?"),
        phoneForm(next),
      ],
    }),
    step("s_reward", "reward", "Reward", {
      id: next(),
      type: "container",
      props: {},
      style: {},
      children: reward(),
    }),
  ]);
}
