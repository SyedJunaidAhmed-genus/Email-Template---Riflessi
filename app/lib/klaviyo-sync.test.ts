/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  KLAVIYO_LIST_HELP,
  KLAVIYO_SIGNUP_EVENT,
  klaviyoProfileProperties,
  resolveKlaviyoLists,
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
  assert.equal("ep_answer_" in props, false);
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
