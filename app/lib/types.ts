import type { Trigger } from "./triggers";
import type { Targeting } from "./targeting";
import type { Frequency } from "./frequency";

export type ShopSettings = {
  double_opt_in: boolean;
  show_on_mobile: boolean;
  show_on_desktop: boolean;
  use_shadow_dom: boolean;
  tag_customers: boolean;
  tag_driven_orders: boolean;
  tag_country: "dont_tag" | "geo_ip" | "storefront";
  legal_name: string;
  terms_url: string;
  privacy_url: string;
  compliance_confirmed: boolean;
  default_logo_url: string;
  subscriber_retention_days: number | null;
  delete_expired_codes: boolean;
  custom_event_names: string;
  signup_hook: string;
  billing_usage?: {
    period_end: string | null;
    amount_billed: number;
    reported_visitors: number;
  };
};

export const DEFAULT_SETTINGS: ShopSettings = {
  double_opt_in: false,
  show_on_mobile: true,
  show_on_desktop: true,
  use_shadow_dom: false,
  tag_customers: true,
  tag_driven_orders: true,
  tag_country: "dont_tag",
  legal_name: "",
  terms_url: "",
  privacy_url: "",
  compliance_confirmed: false,
  default_logo_url: "",
  subscriber_retention_days: null,
  delete_expired_codes: true,
  custom_event_names: "",
  signup_hook: "",
};

export type ShopRecord = {
  id: string;
  shop_domain: string;
  shopify_shop_id: string | null;
  name: string | null;
  currency_code: string;
  iana_timezone: string;
  bootstrap_status: string;
  billing_plan_name: string | null;
  subscription_id: string | null;
  settings: ShopSettings;
  popups_disabled: boolean;
  popups_paused_by_merchant: boolean;
  popups_paused_at: string | null;
  popups_paused_by: string | null;
  pinned_app_version: string | null;
};

export type SyncJobType =
  | "bootstrap"
  | "klaviyo_flush"
  | "sync_shop"
  | "reward_pool"
  | "shopify_tag"
  | "code_cleanup"
  | "delay_optimize"
  | "report_export"
  | "billing_usage";

export type CampaignStatus = "draft" | "published" | "paused";

export type PopupTrigger = {
  type: "delay" | "exit" | "scroll";
  delayMs: number;
  scrollPercent: number;
};

export type PopupDesign = {
  background: string;
  text: string;
  accent: string;
  overlay: string;
};

export type CampaignConfig = {
  headline: string;
  subheadline: string;
  buttonText: string;
  successMessage: string;
  collectEmail: boolean;
  collectSms: boolean;
  discountCode: string;
  rewardId: string;
  trigger: PopupTrigger;
  frequencyDays: number;
  holdoutPercent: number;
  design: PopupDesign;
  skeletonId?: string | null;
  skinId?: string | null;
};

export const DEFAULT_CAMPAIGN_CONFIG: CampaignConfig = {
  headline: "Get 10% off your first order",
  subheadline: "Join the list for new drops and exclusive offers.",
  buttonText: "Unlock my discount",
  successMessage: "You are in. Check your inbox for the code.",
  collectEmail: true,
  collectSms: false,
  discountCode: "",
  rewardId: "",
  trigger: { type: "delay", delayMs: 4000, scrollPercent: 40 },
  frequencyDays: 7,
  holdoutPercent: 5,
  design: {
    background: "#ffffff",
    text: "#111111",
    accent: "#111111",
    overlay: "rgba(0,0,0,0.45)",
  },
};

export type TemplateRecord = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string | null;
  default_config: CampaignConfig;
};

export type CampaignRecord = {
  id: string;
  shop_id: string;
  template_id: string | null;
  name: string;
  status: CampaignStatus;
  config: CampaignConfig;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  triggers: Trigger[];
  targeting: Targeting;
  frequency: Frequency;
};

export type SubscriberRecord = {
  id: string;
  shop_id: string;
  campaign_id: string | null;
  email: string | null;
  phone: string | null;
  email_consent: boolean;
  sms_consent: boolean;
  klaviyo_status: string;
  consent_snapshot?: unknown;
  created_at: string;
};
