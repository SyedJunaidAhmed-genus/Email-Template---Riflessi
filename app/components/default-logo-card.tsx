import { useRef, useState } from "react";
import { useSubmit } from "react-router";
import {
  LOGO_ACCEPT,
  LOGO_MAX_BYTES,
  allowedLogoType,
  filterLibraryImages,
  type SetupLibraryImage,
} from "../lib/setup-document";

export function DefaultLogoCard({
  currentUrl,
  shopLogoUrl,
  library,
  busy,
}: {
  currentUrl: string;
  shopLogoUrl: string;
  library: SetupLibraryImage[];
  busy: boolean;
}) {
  const submit = useSubmit();
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(currentUrl);
  const matches = filterLibraryImages(library, query);
  const importLabel = currentUrl ? "Reimport logo" : "Import logo";

  const save = (url: string) => {
    setError("");
    submit({ intent: "logo", defaultLogoUrl: url }, { method: "post" });
  };

  const openLibrary = () => {
    const modal = document.getElementById("settings-logo-library") as
      | (HTMLElement & { showOverlay?: () => void })
      | null;
    modal?.showOverlay?.();
  };

  const closeLibrary = () => {
    const modal = document.getElementById("settings-logo-library") as
      | (HTMLElement & { hideOverlay?: () => void })
      | null;
    modal?.hideOverlay?.();
  };

  return (
    <s-section heading="Default logo">
      <s-paragraph color="subdued">Default logo for new popups. Existing campaigns are unchanged.</s-paragraph>
      {error ? <s-banner tone="critical">{error}</s-banner> : null}
      <s-box padding="large" border="base" borderRadius="base" background="subdued">
        <s-stack direction="block" gap="base">
          {currentUrl ? (
            <img
              src={currentUrl}
              alt="Default logo"
              style={{ maxHeight: 120, maxWidth: "100%", objectFit: "contain" }}
            />
          ) : (
            <s-paragraph color="subdued">No image selected</s-paragraph>
          )}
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
              if (!allowedLogoType(file.type, file.name)) {
                setError("Use a PNG, JPG, WEBP, or GIF.");
                return;
              }
              if (file.size > LOGO_MAX_BYTES) {
                setError("Logo must be 2 MB or smaller.");
                return;
              }
              const reader = new FileReader();
              reader.onload = () => save(String(reader.result || ""));
              reader.readAsDataURL(file);
            }}
          />
          <s-stack direction="inline" gap="small">
            <s-button type="button" {...(busy ? { loading: true } : {})} onClick={() => fileRef.current?.click()}>
              Upload
            </s-button>
            <s-button
              type="button"
              {...(busy ? { loading: true } : {})}
              {...(shopLogoUrl ? {} : { disabled: true })}
              onClick={() => {
                if (!shopLogoUrl) {
                  setError("We could not find a logo on your Shopify store.");
                  return;
                }
                save(shopLogoUrl);
              }}
            >
              {importLabel}
            </s-button>
            <s-button type="button" onClick={openLibrary}>
              Library
            </s-button>
          </s-stack>
        </s-stack>
      </s-box>
      {currentUrl ? (
        <s-button type="button" {...(busy ? { loading: true } : {})} onClick={() => save("")}>
          Remove logo
        </s-button>
      ) : null}
      <s-modal id="settings-logo-library" heading="Your library" onHide={() => setQuery("")}>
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
            save(selected);
            closeLibrary();
          }}
        >
          Use selected
        </s-button>
      </s-modal>
    </s-section>
  );
}
