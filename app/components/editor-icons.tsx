import {
  Cake,
  CheckSquare,
  Circle,
  Clock,
  CursorClick,
  Envelope,
  GameController,
  Gift,
  Image,
  ListChecks,
  Phone,
  Question,
  RadioButton,
  Rows,
  ShieldCheck,
  Square,
  SquaresFour,
  Stack,
  TextAa,
  TextHOne,
  TextHTwo,
  TextT,
  Textbox,
  User,
  type Icon,
} from "@phosphor-icons/react";
import type { ElementType, StepType } from "@email-popup/schema";

/**
 * One glyph per element and step type, from the single icon family in SPEC 10.6.
 * Types not listed fall back to a neutral square rather than going unlabelled.
 */
const ELEMENT_ICONS: Partial<Record<ElementType, Icon>> = {
  placeholder: SquaresFour,
  container: Square,
  randomized_container: Stack,
  heading1: TextHOne,
  heading2: TextHTwo,
  text: TextT,
  inline_text: TextAa,
  image: Image,
  icon: Circle,
  countdown: Clock,
  button: CursorClick,
  submit_button: CursorClick,
  plain_button: CursorClick,
  form: Rows,
  input_name: User,
  input_email: Envelope,
  input_phone: Phone,
  input_birthday: Cake,
  checkbox: CheckSquare,
  consent_block: ShieldCheck,
  choice_group: ListChecks,
  choice: RadioButton,
  game: GameController,
};

const STEP_ICONS: Record<StepType, Icon> = {
  floating_button: CursorClick,
  game: GameController,
  question: Question,
  capture_email: Envelope,
  capture_phone: Phone,
  reward: Gift,
  message: Textbox,
  custom: Square,
};

export function ElementIcon({ type, size = 16 }: { type: ElementType | string; size?: number }) {
  const Glyph = ELEMENT_ICONS[type as ElementType] ?? Square;
  return <Glyph size={size} weight="regular" aria-hidden />;
}

export function StepIcon({ type, size = 16 }: { type: StepType; size?: number }) {
  const Glyph = STEP_ICONS[type] ?? Square;
  return <Glyph size={size} weight="regular" aria-hidden />;
}
