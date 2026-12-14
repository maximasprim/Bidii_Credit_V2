import type { CampaignTheme } from "../../../lib/surveyApi";

/** The accent colours HR can pick from. Each is a strip on the card, a tinted icon, and the button colour. */
export const THEME_COLOUR: Record<CampaignTheme, string> = {
  ember: "#F4801F",
  blue: "#2563EB",
  green: "#16A34A",
  purple: "#7C3AED",
  rose: "#E11D48",
  slate: "#475569",
};
export const THEME_LABEL: Record<CampaignTheme, string> = { ember: "Orange", blue: "Blue", green: "Green", purple: "Purple", rose: "Rose", slate: "Grey" };
