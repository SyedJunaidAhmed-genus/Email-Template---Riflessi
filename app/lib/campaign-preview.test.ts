/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignPreviewDocument } from "./campaign-preview.ts";
import { DEFAULT_CAMPAIGN_CONFIG } from "./types.ts";
import { starterPopupDocument } from "./editor-document.ts";

test("preview uses the saved variant document when present", () => {
  const document = starterPopupDocument("v1", "Studio");
  const preview = campaignPreviewDocument({
    campaignId: "c1",
    name: "Studio",
    config: DEFAULT_CAMPAIGN_CONFIG,
    document,
  });
  assert.equal(preview.id, document.id);
  assert.equal(preview.steps.length, document.steps.length);
});

test("preview builds from campaign content when there is no document", () => {
  const preview = campaignPreviewDocument({
    campaignId: "c1",
    name: "Studio",
    config: {
      ...DEFAULT_CAMPAIGN_CONFIG,
      headline: "Get 10% off your first order",
      buttonText: "Unlock my discount",
    },
  });
  assert.equal(preview.id, "c1");
  const form = preview.steps[0]?.content;
  const kids = form && "children" in form ? form.children : [];
  const headline = kids?.find((node) => node.id === "headline");
  const button = kids?.find((node) => node.id === "go");
  assert.equal(headline && "content" in headline.props ? headline.props.content : "", "Get 10% off your first order");
  assert.equal(button && "label" in button.props ? button.props.label : "", "Unlock my discount");
});
