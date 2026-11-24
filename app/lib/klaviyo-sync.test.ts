/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KLAVIYO_LIST_HELP,
  KLAVIYO_RECONNECT_ERROR,
  KLAVIYO_RETRY_ERROR,
  KLAVIYO_SIGNUP_EVENT,
  klaviyoMerchantSyncError,
  klaviyoProfileImportAttributes,
  klaviyoProfileProperties,
  klaviyoSubscribeProfile,
  resolveKlaviyoLists,
  shouldQueueKlaviyoRetry,
  shouldSubscribeEmail,
  shouldSubscribeSms,
  signupEventProperties,
} from "./klaviyo-sync.ts";

test("blank shop lists mean that channel is not subscribed", () => {
  const none = resolveKlaviyoLists({ shop: { emailListId: "", smsListId: null } });
  assert.equal(none.emailListId, null);
  assert.equal(none.smsListId, null);
  assert.equal(
    shouldSubscribeEmail({ email: "a@b.com", emailConsent: true, emailListId: null }),
    false,
  );
  assert.match(KLAVIYO_LIST_HELP, /leave a list blank/i);
});

test("legacy list_id is the shop email default", () => {
  const lists = resolveKlaviyoLists({ shop: { listId: "L1" } });
  assert.equal(lists.emailListId, "L1");
});

test("variant override wins over the shop default, including clearing a list", () => {
  const lists = resolveKlaviyoLists({
    variant: { emailListId: "V1", smsListId: "" },
    shop: { emailListId: "S1", smsListId: "S2" },
  });
  assert.equal(lists.emailListId, "V1");
  assert.equal(lists.smsListId, null);
});

test("omitted variant fields fall through to the shop", () => {
  const lists = resolveKlaviyoLists({
    variant: {},
    shop: { emailListId: "S1", smsListId: "S2" },
  });
  assert.equal(lists.emailListId, "S1");
  assert.equal(lists.smsListId, "S2");
});

test("profile properties include campaign, reward code, and quiz answers", () => {
  const props = klaviyoProfileProperties({
    campaign: "c1",
    variant: "v1",
    game: "spin_wheel",
    rewardCode: "WELCOME-AAAA",
    answers: { skin_type: "dry", "": "skip", skip: "" },
  });
  assert.equal(props.ep_campaign, "c1");
  assert.equal(props.ep_variant, "v1");
  assert.equal(props.ep_game, "spin_wheel");
  assert.equal(props.ep_reward_code, "WELCOME-AAAA");
  assert.equal(props.ep_answer_skin_type, "dry");
  assert.equal(props.ep_answer_, undefined);
});

test("signup event keeps nulls when game or reward is absent", () => {
  assert.equal(KLAVIYO_SIGNUP_EVENT, "Email Popup Signup");
  assert.deepEqual(signupEventProperties({ campaign: "c", variant: "v" }), {
    campaign: "c",
    variant: "v",
    game: null,
    reward: null,
  });
});

test("SMS subscribe requires consent and a list", () => {
  assert.equal(
    shouldSubscribeSms({ phone: "+15551212", smsConsent: true, smsListId: "L" }),
    true,
  );
  assert.equal(
    shouldSubscribeSms({ phone: "+15551212", smsConsent: false, smsListId: "L" }),
    false,
  );
});

test("sync banners hide raw Klaviyo JSON and retry on their own", () => {
  const raw =
    'Klaviyo email sync failed (400): {"errors":[{"detail":"\'properties\' is not a valid field for the resource \'profile\'."}]}';
  assert.equal(klaviyoMerchantSyncError(raw), KLAVIYO_RETRY_ERROR);
  assert.equal(
    klaviyoMerchantSyncError("invalid_grant"),
    KLAVIYO_RECONNECT_ERROR,
  );
  assert.equal(klaviyoMerchantSyncError(KLAVIYO_RECONNECT_ERROR), KLAVIYO_RECONNECT_ERROR);
  const now = Date.parse("2026-11-24T12:00:00Z");
  assert.equal(
    shouldQueueKlaviyoRetry({
      connected: true,
      lastError: raw,
      errorSubscribers: 2,
      flushQueued: false,
      lastFlushFinishedAt: "2026-09-15T17:26:28.021Z",
      now,
    }),
    true,
  );
  assert.equal(
    shouldQueueKlaviyoRetry({
      connected: false,
      lastError: KLAVIYO_RECONNECT_ERROR,
      errorSubscribers: 2,
      flushQueued: false,
      lastFlushFinishedAt: null,
      now,
    }),
    false,
  );
  assert.equal(
    shouldQueueKlaviyoRetry({
      connected: true,
      lastError: null,
      errorSubscribers: 0,
      flushQueued: false,
      lastFlushFinishedAt: null,
      now,
    }),
    false,
  );
});

test("list subscribe payloads omit profile properties", () => {
  const profile = klaviyoSubscribeProfile({
    email: "a@b.com",
    phone: "+15551212",
    subscriptions: { email: { marketing: { consent: "SUBSCRIBED" } } },
  });
  assert.equal(profile.attributes.email, "a@b.com");
  assert.equal(profile.attributes.properties, undefined);
  assert.equal(profile.attributes.first_name, undefined);
});

test("profile import carries names and quiz properties", () => {
  const attributes = klaviyoProfileImportAttributes({
    email: "a@b.com",
    phone: null,
    firstName: "Ada",
    lastName: "Lovelace",
    properties: { ep_campaign: "c1", ep_answer_size: "M" },
  });
  assert.deepEqual(attributes, {
    email: "a@b.com",
    first_name: "Ada",
    last_name: "Lovelace",
    properties: { ep_campaign: "c1", ep_answer_size: "M" },
  });
  assert.equal(
    klaviyoProfileImportAttributes({
      email: null,
      phone: null,
      firstName: "Ada",
      lastName: null,
      properties: {},
    }),
    null,
  );
});
