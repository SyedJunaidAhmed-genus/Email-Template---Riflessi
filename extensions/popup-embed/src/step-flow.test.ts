/* eslint-env node */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { renderPopup } from "@email-popup/renderer";
import { SKELETON_IDS, skeletonDocument, skeletonMeta } from "../../../app/lib/skeletons.ts";
import {
  contentSteps,
  firstContentStepId,
  nextAfterCapture,
  resolveGoto,
  shouldAdvanceOnAnswer,
  stepTypesInOrder,
} from "./step-flow.ts";

test("every skeleton content step is reachable in order, including game quiz email phone reward", () => {
  const expected: Record<(typeof SKELETON_IDS)[number], string[]> = {
    plain_email: ["capture_email", "reward"],
    email_sms: ["capture_email", "capture_phone", "reward"],
    quiz_email: ["question", "capture_email", "reward"],
    game_email: ["game", "capture_email", "reward"],
    game_quiz_email_sms: ["game", "question", "capture_email", "capture_phone", "reward"],
    exit_offer: ["capture_email", "reward"],
  };
  for (const id of SKELETON_IDS) {
    const doc = skeletonDocument(id, `doc_${id}`, skeletonMeta(id)?.name || id);
    assert.deepEqual(stepTypesInOrder(doc), expected[id], id);
    let current = firstContentStepId(doc);
    const seen: string[] = [];
    const content = contentSteps(doc);
    for (const step of content) {
      assert.equal(current, step.id, `${id} stalled before ${step.type}`);
      seen.push(step.type);
      current = resolveGoto(doc, current, "next");
    }
    assert.equal(current, "", `${id} should end after the last content step`);
    assert.deepEqual(seen, expected[id], id);
  }
});

test("email and phone capture advance to the next template step, not a skip to reward", () => {
  const doc = skeletonDocument("game_quiz_email_sms", "d1", "Full");
  assert.equal(nextAfterCapture(doc, "s_game"), "s_question");
  assert.equal(nextAfterCapture(doc, "s_question"), "s_capture");
  assert.equal(nextAfterCapture(doc, "s_capture"), "s_phone");
  assert.equal(nextAfterCapture(doc, "s_phone"), "s_reward");
  assert.equal(nextAfterCapture(doc, "s_reward"), "");
});

test("a single quiz answer advances; multi-select does not", () => {
  const quiz = skeletonDocument("quiz_email", "d1", "Quiz").steps.find((step) => step.type === "question");
  assert.equal(shouldAdvanceOnAnswer(quiz), true);
  assert.equal(
    shouldAdvanceOnAnswer({
      id: "s_q",
      type: "question",
      name: "Q",
      content: {
        id: "g",
        type: "choice_group",
        props: { questionKey: "q", questionText: "Q", multiSelect: true },
        style: {},
        children: [],
      },
    }),
    false,
  );
});

test("renderer paints every skeleton step when setStep walks the template", () => {
  for (const id of SKELETON_IDS) {
    const { document } = parseHTML("<html><body></body></html>");
    const doc = skeletonDocument(id, `paint_${id}`, skeletonMeta(id)?.name || id);
    const start = firstContentStepId(doc);
    const result = renderPopup(doc, { document, stepId: start });
    assert.ok(result, id);
    for (const step of contentSteps(doc)) {
      result.setStep(step.id);
      const html = result.root.outerHTML;
      if (step.type === "game") {
        assert.match(html, /data-ep-game="/, `${id} game host missing`);
      }
      if (step.type === "question") {
        assert.match(html, /data-question-key=/, `${id} quiz choices missing`);
      }
      if (step.type === "capture_email") {
        assert.match(html, /type="email"/, `${id} email field missing`);
      }
      if (step.type === "capture_phone") {
        assert.match(html, /type="tel"/, `${id} phone field missing`);
      }
      if (step.type === "reward") {
        assert.match(html, /You're in|Your code|reward/i, `${id} reward copy missing`);
      }
    }
    result.destroy();
  }
});
