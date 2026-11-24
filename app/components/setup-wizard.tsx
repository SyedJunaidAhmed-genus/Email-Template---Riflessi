import { useRef, useState, type ReactNode, type Ref } from "react";
import { Form, useNavigate } from "react-router";
import {
  DEFAULT_THEME_TOKENS,
  REQUIRED_COLOR_TOKENS,
  type PopupDocument,
} from "@email-popup/schema";
import {
  FONT_CHOICES,
  colorTokenLabel,
  hexForColorInput,
  isSystemFont,
  nextColorTokenKey,
  normalizeThemeHex,
  sortThemeColorEntries,
} from "@email-popup/editor-ui";
import { applyBrandToDocument, type BrandImportPreview } from "../lib/brand-import";
import type { LegalSettings } from "../lib/compliance";
import type { RewardRecord } from "../lib/rewards";
import {
  LOGO_ACCEPT,
  LOGO_MAX_BYTES,
  allowedLogoType,
  filterLibraryImages,
  readDesktopPhoto,
  setDesktopPhoto,
  nextSetupStep,
  patchFloatingButton,
  previousSetupStep,
  type SetupLibraryImage,
  type SetupStep,
} from "../lib/setup-document";
import { fitShellLogo, setShellLogo, shellLogoUrl } from "../lib/shop-settings";
import type { Trigger } from "../lib/triggers";
import { CampaignPreview } from "./campaign-preview";
import {
  ChoiceCard,
  CollectionStepPanel,
  FirstStepPanel,
  RewardStepPanel,
  TriggersStepPanel,
} from "./setup-flow-steps";

export function SetupWizard({
  step,
  campaignId,
  campaignName,
  document,
  brand,
  shopLogoUrl,
  library,
  busy,
  collectEmail,
  collectSms,
  legal,
  rewards,
  rewardId,
  triggers,
  formRef,
}: {
  step: Exclude<SetupStep, "template" | "publish">;
  campaignId: string;
  campaignName: string;
  document: PopupDocument;
  brand: BrandImportPreview;
  shopLogoUrl: string;
  library: SetupLibraryImage[];
  busy: boolean;
  collectEmail: boolean;
  collectSms: boolean;
  legal: LegalSettings;
  rewards: RewardRecord[];
  rewardId: string;
  triggers: Trigger[];
  formRef?: Ref<HTMLFormElement>;
}) {
  const [working, setWorking] = useState(() => fitShellLogo(document));
  const [emailOn, setEmailOn] = useState(collectEmail);
  const [smsOn, setSmsOn] = useState(collectSms);
  const [legalFields, setLegalFields] = useState(legal);
  const [selectedReward, setSelectedReward] = useState(rewardId);
  const [triggerItems, setTriggerItems] = useState(triggers);

  const navigate = useNavigate();
  const next = nextSetupStep(step);
  const previous = previousSetupStep(step);
  const showPreview = step !== "triggers";
  const flow =
    step === "collection" ? "collection" : step === "reward" ? "reward" : step === "triggers" ? "triggers" : "document";

  const stepActions = () => (
    <s-stack direction="inline" gap="base" justifyContent="end">
      {previous ? (
        <s-button
          type="button"
          variant="secondary"
          onClick={() => navigate(`/app/setup?campaign=${campaignId}&step=${previous}`)}
        >
          Previous
        </s-button>
      ) : (
        <s-button type="button" variant="secondary" onClick={() => navigate("/app/campaigns")}>
          Cancel
        </s-button>
      )}
      <s-button type="submit" variant="primary" {...(busy ? { loading: true } : {})}>
        Next
      </s-button>
    </s-stack>
  );

  return (
    <Form method="post" ref={formRef}>
      <input type="hidden" name="intent" value="save" />
      <input type="hidden" name="flow" value={flow} />
      <input type="hidden" name="campaignId" value={campaignId} />
      <input type="hidden" name="nextStep" value={next || "publish"} />
      <input type="hidden" name="document" value={JSON.stringify(working)} />
      <input type="hidden" name="collectEmail" value={emailOn ? "on" : ""} />
      <input type="hidden" name="collectSms" value={smsOn ? "on" : ""} />
      <input type="hidden" name="legalName" value={legalFields.legalName} />
      <input type="hidden" name="termsUrl" value={legalFields.termsUrl} />
      <input type="hidden" name="privacyUrl" value={legalFields.privacyUrl} />
      <input type="hidden" name="complianceConfirmed" value={legalFields.complianceConfirmed ? "on" : ""} />
      <input type="hidden" name="rewardId" value={selectedReward} />
      <input type="hidden" name="triggersJson" value={JSON.stringify(triggerItems)} />
    <s-stack direction="block" gap="large">
      <s-grid
        gridTemplateColumns={showPreview ? "minmax(280px, 1fr) minmax(280px, 1fr)" : "1fr"}
        gap="large"
      >
        {step === "theme" ? (
          <ThemeStep document={working} brand={brand} onChange={setWorking} />
        ) : null}
        {step === "logo" ? (
          <LogoStep
            document={working}
            shopLogoUrl={shopLogoUrl}
            library={library}
            onChange={setWorking}
          />
        ) : null}
        {step === "button" ? (
          <ButtonStep document={working} onChange={setWorking} />
        ) : null}
        {step === "first" ? <FirstStepPanel document={working} onChange={setWorking} /> : null}
        {step === "collection" ? (
          <CollectionStepPanel
            document={working}
            collectEmail={emailOn}
            collectSms={smsOn}
            legal={legalFields}
            campaignId={campaignId}
            onDocument={setWorking}
            onCollectEmail={setEmailOn}
            onCollectSms={setSmsOn}
            onLegal={setLegalFields}
          />
        ) : null}
        {step === "reward" ? (
          <RewardStepPanel
            rewards={rewards}
            rewardId={selectedReward}
            campaignId={campaignId}
            busy={busy}
            onRewardId={setSelectedReward}
          />
        ) : null}
        {step === "triggers" ? (
          <TriggersStepPanel triggers={triggerItems} onChange={setTriggerItems} />
        ) : null}
        {showPreview ? (
          <CampaignPreview
            document={working}
            name={campaignName}
            mode={step === "button" ? "floating" : "popup"}
          />
        ) : null}
      </s-grid>
      {stepActions()}
    </s-stack>
    </Form>
  );
}

function ThemeStep({
  document: doc,
  brand,
  onChange,
}: {
  document: PopupDocument;
  brand: BrandImportPreview;
  onChange: (doc: PopupDocument) => void;
}) {
  const scheme = brand.schemes[0];
  const applyColors = () => {
    if (!scheme) return;
    onChange(applyBrandToDocument(doc, { colors: scheme.colors }));
  };
  const applyFonts = () => {
    if (!brand.fonts.display && !brand.fonts.body) return;
    onChange(applyBrandToDocument(doc, { fonts: brand.fonts }));
  };
  const applyRadius = () => {
    onChange(
      applyBrandToDocument(doc, {
        radius: brand.radius ?? DEFAULT_THEME_TOKENS.radius.base,
      }),
    );
  };

  return (
    <s-section heading="Customize theme">
      <s-paragraph color="subdued">
        Import from your storefront, then change as little or as much as you want. You can still
        edit these in the editor after you publish.
      </s-paragraph>
      <s-stack direction="block" gap="large">
        <BrandSection
          title="Colors"
          action="Use brand colors"
          onAction={scheme ? applyColors : undefined}
        >
          {sortThemeColorEntries(doc.theme.colors, REQUIRED_COLOR_TOKENS).map(([key, value]) => (
            <ColorRow
              key={key}
              token={key}
              value={value}
              removable={!REQUIRED_COLOR_TOKENS.includes(key as (typeof REQUIRED_COLOR_TOKENS)[number])}
              onChange={(hex) =>
                onChange({ ...doc, theme: { ...doc.theme, colors: { ...doc.theme.colors, [key]: hex } } })
              }
              onRemove={() => {
                const colors = { ...doc.theme.colors };
                delete colors[key];
                onChange({ ...doc, theme: { ...doc.theme, colors } });
              }}
            />
          ))}
          <s-button
            type="button"
            onClick={() => {
              const key = nextColorTokenKey(doc.theme.colors);
              onChange({
                ...doc,
                theme: { ...doc.theme, colors: { ...doc.theme.colors, [key]: "#FFFFFF" } },
              });
            }}
          >
            Add a color
          </s-button>
          {scheme ? (
            <s-button type="button" onClick={applyColors}>
              Import from storefront
            </s-button>
          ) : (
            <s-paragraph color="subdued">
              We could not read colours from the theme. You can set them here or in the editor.
            </s-paragraph>
          )}
          {brand.schemes.length > 1
            ? brand.schemes.map((item) => (
                <s-button
                  key={item.id}
                  type="button"
                  onClick={() => onChange(applyBrandToDocument(doc, { colors: item.colors }))}
                >
                  {item.label}
                </s-button>
              ))
            : null}
        </BrandSection>

        <BrandSection
          title="Fonts"
          action="Use brand fonts"
          onAction={brand.fonts.display || brand.fonts.body ? applyFonts : undefined}
        >
          <FontRow
            label="Display font"
            family={doc.theme.fonts.display.family}
            onChange={(family) =>
              onChange({
                ...doc,
                theme: {
                  ...doc.theme,
                  fonts: {
                    ...doc.theme.fonts,
                    display: {
                      ...doc.theme.fonts.display,
                      family,
                      source: isSystemFont(family) ? "system" : "google",
                    },
                  },
                },
              })
            }
          />
          <FontRow
            label="Body font"
            family={doc.theme.fonts.body.family}
            onChange={(family) =>
              onChange({
                ...doc,
                theme: {
                  ...doc.theme,
                  fonts: {
                    ...doc.theme.fonts,
                    body: {
                      ...doc.theme.fonts.body,
                      family,
                      source: isSystemFont(family) ? "system" : "google",
                    },
                  },
                },
              })
            }
          />
          {brand.fonts.display || brand.fonts.body ? (
            <s-button type="button" onClick={applyFonts}>
              Import fonts from your storefront
            </s-button>
          ) : null}
        </BrandSection>

        <BrandSection title="Border radius" action="Use brand border radius" onAction={applyRadius}>
          <UnitField
            label="Border radius"
            value={doc.theme.radius.base}
            onChange={(base) => onChange({ ...doc, theme: { ...doc.theme, radius: { base } } })}
          />
        </BrandSection>

        <BrandSection
          title="Text styles"
          action="Use brand text styles"
          onAction={() =>
            onChange({ ...doc, theme: { ...doc.theme, textStyles: DEFAULT_THEME_TOKENS.textStyles } })
          }
        >
          <s-paragraph color="subdued">
            {Object.keys(doc.theme.textStyles).join(", ")}. Fine-tune sizes in the editor.
          </s-paragraph>
        </BrandSection>
      </s-stack>
    </s-section>
  );
}

function LogoStep({
  document: doc,
  shopLogoUrl,
  library,
  onChange,
}: {
  document: PopupDocument;
  shopLogoUrl: string;
  library: SetupLibraryImage[];
  onChange: (doc: PopupDocument) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [photoQuery, setPhotoQuery] = useState("");
  const [photoPick, setPhotoPick] = useState("");
  const [pendingSide, setPendingSide] = useState<"left" | "right">("left");
  const current = shellLogoUrl(doc);
  const photo = readDesktopPhoto(doc);
  const side = photo?.side ?? pendingSide;
  const photoMatches = filterLibraryImages(library, photoQuery);

  const readImage = (file: File, apply: (url: string) => void) => {
    if (!allowedLogoType(file.type, file.name)) {
      setError("Use a PNG, JPG, WEBP, or GIF.");
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError("Image must be 2 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError("");
      apply(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const openPhotoLibrary = () => {
    const modal = document.getElementById("setup-photo-library") as
      | (HTMLElement & { showOverlay?: () => void })
      | null;
    modal?.showOverlay?.();
  };

  const closePhotoLibrary = () => {
    const modal = document.getElementById("setup-photo-library") as
      | (HTMLElement & { hideOverlay?: () => void })
      | null;
    modal?.hideOverlay?.();
  };
  const matches = filterLibraryImages(library, query);

  const openLibrary = () => {
    const modal = document.getElementById("setup-logo-library") as
      | (HTMLElement & { showOverlay?: () => void })
      | null;
    modal?.showOverlay?.();
  };

  const closeLibrary = () => {
    const modal = document.getElementById("setup-logo-library") as
      | (HTMLElement & { hideOverlay?: () => void })
      | null;
    modal?.hideOverlay?.();
  };

  const applyPhoto = (assetId: string) => {
    onChange(setDesktopPhoto(doc, { assetId, side }));
  };

  return (
    <s-stack direction="block" gap="large">
    <s-section heading="Upload your logo">
      <s-stack direction="block" gap="base">
        {error ? <s-banner tone="critical">{error}</s-banner> : null}
        <s-box padding="large" border="base" borderRadius="base" background="subdued">
          {current ? (
            <img
              src={current}
              alt="Logo"
              style={{ display: "block", maxHeight: 56, maxWidth: 168, width: "auto", height: "auto", objectFit: "contain", margin: "0 auto" }}
            />
          ) : (
            <s-paragraph color="subdued">No image selected</s-paragraph>
          )}
        </s-box>
        <s-paragraph color="subdued">
          The logo stays in proportion, up to 168 by 56 pixels, and sits centered above the popup.
        </s-paragraph>
        <input
          ref={fileRef}
          type="file"
          accept={LOGO_ACCEPT}
          aria-label="Upload logo"
          style={{ display: "none" }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            readImage(file, (url) => onChange(setShellLogo(doc, url)));
          }}
        />
        <s-stack direction="inline" gap="small">
          <s-button type="button" onClick={() => fileRef.current?.click()}>
            Upload logo
          </s-button>
          <s-button
            type="button"
            onClick={() => {
              if (!shopLogoUrl) {
                setError("We could not find a logo on your Shopify store.");
                return;
              }
              setError("");
              onChange(setShellLogo(doc, shopLogoUrl));
            }}
          >
            Import logo
          </s-button>
          <s-button type="button" onClick={openLibrary}>
            Library
          </s-button>
        </s-stack>
        {!shopLogoUrl ? (
          <s-paragraph color="subdued">Import logo uses the current logo from your Shopify store.</s-paragraph>
        ) : null}
        <s-button type="button" onClick={() => onChange(setShellLogo(doc, ""))}>
          Remove logo
        </s-button>
      </s-stack>
      <s-modal
        id="setup-logo-library"
        heading="Your library"
        onHide={() => setQuery("")}
      >
        <s-stack direction="block" gap="base">
          <s-text-field
            label="Search images"
            labelAccessibilityVisibility="exclusive"
            value={query}
            placeholder={`Search ${library.length} images`}
            onInput={(event: Event) => {
              const target = event.currentTarget as HTMLInputElement;
              setQuery(String(target.value || ""));
            }}
          />
          {matches.length === 0 ? (
            <s-paragraph color="subdued">No images in your library yet. Upload a logo to add one.</s-paragraph>
          ) : (
            <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="small">
              {matches.map((item) => (
                <s-button
                  key={item.url.slice(0, 80)}
                  type="button"
                  variant={selected === item.url ? "primary" : "secondary"}
                  onClick={() => setSelected(item.url)}
                >
                  <img
                    src={item.url}
                    alt=""
                    style={{ width: "100%", height: 88, objectFit: "cover", borderRadius: 8 }}
                  />
                  {item.label}
                </s-button>
              ))}
            </s-grid>
          )}
        </s-stack>
        <s-button slot="secondary-actions" onClick={closeLibrary}>
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          {...(selected ? {} : { disabled: true })}
          onClick={() => {
            if (!selected) return;
            onChange(setShellLogo(doc, selected));
            closeLibrary();
          }}
        >
          Use selected
        </s-button>
      </s-modal>
    </s-section>
    <s-section heading="Desktop image">
      <s-stack direction="block" gap="base">
        <s-paragraph color="subdued">
          Shown beside the popup on desktop. Hidden on mobile. Check the Desktop preview.
        </s-paragraph>
        <s-box padding="base" border="base" borderRadius="base" background="subdued">
          {photo ? (
            <img
              src={photo.assetId}
              alt=""
              style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8 }}
            />
          ) : (
            <s-paragraph color="subdued">No desktop image yet</s-paragraph>
          )}
        </s-box>
        <input
          ref={photoRef}
          type="file"
          accept={LOGO_ACCEPT}
          aria-label="Upload desktop image"
          style={{ display: "none" }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            readImage(file, applyPhoto);
          }}
        />
        <s-stack direction="inline" gap="small">
          <s-button type="button" onClick={() => photoRef.current?.click()}>
            Upload image
          </s-button>
          <s-button type="button" onClick={openPhotoLibrary}>
            Library
          </s-button>
        </s-stack>
        <ChoiceCard
          selected={side === "left"}
          title="Left"
          help="Image on the left, content on the right."
          onClick={() => {
            setPendingSide("left");
            if (photo) onChange(setDesktopPhoto(doc, { side: "left" }));
          }}
        />
        <ChoiceCard
          selected={side === "right"}
          title="Right"
          help="Content on the left, image on the right."
          onClick={() => {
            setPendingSide("right");
            if (photo) onChange(setDesktopPhoto(doc, { side: "right" }));
          }}
        />
      </s-stack>
      <s-modal id="setup-photo-library" heading="Your library" onHide={() => setPhotoQuery("")}>
        <s-stack direction="block" gap="base">
          <s-text-field
            label="Search images"
            labelAccessibilityVisibility="exclusive"
            value={photoQuery}
            placeholder={`Search ${library.length} images`}
            onInput={(event: Event) => {
              const target = event.currentTarget as HTMLInputElement;
              setPhotoQuery(String(target.value || ""));
            }}
          />
          {photoMatches.length === 0 ? (
            <s-paragraph color="subdued">No images in your library yet. Upload an image to add one.</s-paragraph>
          ) : (
            <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="small">
              {photoMatches.map((item) => (
                <s-button
                  key={item.url.slice(0, 80)}
                  type="button"
                  variant={photoPick === item.url ? "primary" : "secondary"}
                  onClick={() => setPhotoPick(item.url)}
                >
                  <img
                    src={item.url}
                    alt=""
                    style={{ width: "100%", height: 88, objectFit: "cover", borderRadius: 8 }}
                  />
                  {item.label}
                </s-button>
              ))}
            </s-grid>
          )}
        </s-stack>
        <s-button slot="secondary-actions" onClick={closePhotoLibrary}>
          Cancel
        </s-button>
        <s-button
          slot="primary-action"
          variant="primary"
          {...(photoPick ? {} : { disabled: true })}
          onClick={() => {
            if (!photoPick) return;
            applyPhoto(photoPick);
            closePhotoLibrary();
          }}
        >
          Use selected
        </s-button>
      </s-modal>
    </s-section>
    </s-stack>
  );
}

function ButtonStep({
  document: doc,
  onChange,
}: {
  document: PopupDocument;
  onChange: (doc: PopupDocument) => void;
}) {
  const button = doc.settings.floatingButton;
  const setPosition = (position: PopupDocument["settings"]["floatingButton"]["position"]) => {
    onChange(patchFloatingButton(doc, { enabled: true, position }));
  };

  return (
    <s-section heading="Add a floating button">
      <s-paragraph color="subdued">
        A small closable CTA that floats on the screen when the popup is closed.
      </s-paragraph>
      <s-stack direction="block" gap="small">
        <ChoiceCard
          selected={button.enabled && button.position === "bottom-left"}
          title="Bottom left"
          onClick={() => setPosition("bottom-left")}
        />
        <ChoiceCard
          selected={button.enabled && button.position === "bottom-right"}
          title="Bottom right"
          onClick={() => setPosition("bottom-right")}
        />
        <ChoiceCard
          selected={button.enabled && button.position === "left-wall"}
          title="Left wall"
          onClick={() => setPosition("left-wall")}
        />
        <ChoiceCard
          selected={button.enabled && button.position === "right-wall"}
          title="Right wall"
          onClick={() => setPosition("right-wall")}
        />
        <ChoiceCard
          selected={!button.enabled}
          title="No floating button"
          help="Once closed, visitors will not be able to reopen the popup."
          onClick={() => onChange(patchFloatingButton(doc, { enabled: false }))}
        />
      </s-stack>
    </s-section>
  );
}

function BrandSection({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <s-stack direction="block" gap="base">
      <s-stack direction="inline" gap="base" justifyContent="space-between">
        <s-heading>{title}</s-heading>
        {onAction ? (
          <s-button type="button" onClick={onAction}>
            {action}
          </s-button>
        ) : (
          <s-text color="subdued">{action}</s-text>
        )}
      </s-stack>
      {children}
    </s-stack>
  );
}

function ColorRow({
  token,
  value,
  removable,
  onChange,
  onRemove,
}: {
  token: string;
  value: string;
  removable: boolean;
  onChange: (hex: string) => void;
  onRemove: () => void;
}) {
  const hex = hexForColorInput(value);
  return (
    <s-box padding="small" border="base" borderRadius="base">
      <s-stack direction="inline" gap="base" alignItems="center">
        <input
          type="color"
          aria-label={colorTokenLabel(token)}
          value={hex}
          onChange={(event) => onChange(normalizeThemeHex(event.currentTarget.value))}
          style={{ width: 36, height: 36, padding: 0, border: 0, background: "transparent" }}
        />
        <s-stack direction="block" gap="none">
          <s-text>{colorTokenLabel(token)}</s-text>
          <s-text color="subdued">{normalizeThemeHex(value)}</s-text>
        </s-stack>
        {removable ? (
          <s-button type="button" onClick={onRemove}>
            Remove
          </s-button>
        ) : null}
      </s-stack>
    </s-box>
  );
}

function FontRow({
  label,
  family,
  onChange,
}: {
  label: string;
  family: string;
  onChange: (family: string) => void;
}) {
  const options = FONT_CHOICES.includes(family as (typeof FONT_CHOICES)[number])
    ? FONT_CHOICES
    : ([family, ...FONT_CHOICES] as string[]);
  return (
    <s-select
      label={label}
      value={family}
      onChange={(event: Event) => {
        const target = event.currentTarget as HTMLSelectElement;
        if (target?.value) onChange(target.value);
      }}
    >
      {options.map((name) => (
        <s-option key={name} value={name}>
          {name}
        </s-option>
      ))}
    </s-select>
  );
}

function UnitField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <s-box padding="small" border="base" borderRadius="base">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input
          aria-label={label}
          type="number"
          min={0}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(Math.max(0, Number(event.currentTarget.value) || 0))}
          style={{
            flex: 1,
            border: 0,
            background: "transparent",
            font: "inherit",
            outline: "none",
            minWidth: 0,
          }}
        />
        <s-text color="subdued">px</s-text>
      </div>
    </s-box>
  );
}
