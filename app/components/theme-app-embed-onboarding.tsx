import { useState } from "react";
import { polarisString } from "../lib/polaris-field";
import {
  defaultThemeAppEmbedThemeId,
  THEME_APP_EMBED_ONBOARDING as COPY,
  themeOptionLabel,
  type ThemeAppEmbedTheme,
} from "../lib/theme-embed-onboarding";
import { themeAppEmbedDeepLinkUrl } from "../lib/theme-urls";

export function ThemeAppEmbedOnboarding({
  shopDomain,
  apiKey,
  themes,
  liveThemeEnabled,
}: {
  shopDomain: string;
  apiKey: string;
  themes: ThemeAppEmbedTheme[];
  liveThemeEnabled?: boolean;
}) {
  const [themeId, setThemeId] = useState(defaultThemeAppEmbedThemeId(themes));
  const href =
    shopDomain && apiKey ? themeAppEmbedDeepLinkUrl(shopDomain, apiKey, themeId) : "";

  return (
    <s-section heading={COPY.heading}>
      <s-stack direction="block" gap="base">
        <s-paragraph>{COPY.intro}</s-paragraph>
        {liveThemeEnabled != null ? (
          <s-paragraph color="subdued">
            Status: {liveThemeEnabled ? COPY.enabledStatus : COPY.disabledStatus}
          </s-paragraph>
        ) : null}

        {themes.length > 0 ? (
          <s-select
            name="themeId"
            label={COPY.themeLabel}
            value={themeId}
            onChange={(event: Event) => setThemeId(polarisString(event))}
          >
            {themes.map((theme) => (
              <s-option key={theme.id} value={theme.id}>
                {themeOptionLabel(theme)}
              </s-option>
            ))}
          </s-select>
        ) : (
          <s-paragraph color="subdued">{COPY.noThemes}</s-paragraph>
        )}
        <s-paragraph color="subdued">{COPY.themeHelp}</s-paragraph>
        {href ? (
          <s-link href={href} target="_blank">
            {COPY.openEditor}
          </s-link>
        ) : null}

        <s-heading>{COPY.activateHeading}</s-heading>
        <s-unordered-list>
          {COPY.activateSteps.map((step) => (
            <s-list-item key={step}>{step}</s-list-item>
          ))}
        </s-unordered-list>
        <s-paragraph color="subdued">{COPY.editorPreviewNote}</s-paragraph>

        <s-heading>{COPY.deactivateHeading}</s-heading>
        <s-unordered-list>
          {COPY.deactivateSteps.map((step) => (
            <s-list-item key={step}>{step}</s-list-item>
          ))}
        </s-unordered-list>

        <s-heading>{COPY.templatesHeading}</s-heading>
        <s-paragraph>{COPY.templatesBody}</s-paragraph>

        <s-heading>{COPY.configureHeading}</s-heading>
        <s-paragraph>{COPY.configureBody}</s-paragraph>
      </s-stack>
    </s-section>
  );
}