import {
  DEFAULT_THEME_TOKENS,
  type PopupDocument,
} from "@email-popup/schema";

export function starterPopupDocument(id: string, name: string): PopupDocument {
  return {
    version: 2,
    id,
    name,
    theme: DEFAULT_THEME_TOKENS,
    shell: {
      id: "shell",
      type: "container",
      props: {},
      style: {},
      children: [{ id: "ph", type: "placeholder", props: {}, style: {} }],
    },
    steps: [
      {
        id: "s_capture",
        type: "capture_email",
        name: "Email",
        content: {
          id: "email_copy",
          type: "text",
          props: { content: "Join the list", expressionsEnabled: false },
          style: {},
        },
      },
    ],
    settings: {
      layout: "modal",
      overlay: { color: "rgba(0,0,0,0.45)", blur: 0 },
      closeButton: {
        enabled: true,
        delayMs: 0,
        position: "top-right",
      },
      dismissOnOverlayClick: true,
      dismissOnEscape: true,
      floatingButton: {
        enabled: false,
        label: "Open",
        position: "bottom-right",
      },
      a11yLabel: name,
    },
  };
}
