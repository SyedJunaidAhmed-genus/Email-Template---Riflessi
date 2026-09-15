import { useLocation, useNavigation } from "react-router";

export function appPathname(path: string): string {
  const pathname = path.split("?")[0] || "/app";
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname;
}

export function pathFromHref(href: string): { pathname: string; search: string } {
  try {
    if (/^https?:\/\//i.test(href)) {
      const url = new URL(href);
      return { pathname: url.pathname, search: url.search };
    }
  } catch {
    /* relative href */
  }
  const [pathname, query] = href.split("?");
  return { pathname: pathname || "/app", search: query ? `?${query}` : "" };
}

export function isAppPageSwitch(currentPath: string, nextPath: string): boolean {
  return appPathname(currentPath) !== appPathname(nextPath);
}

export function useAppDataLoading(): boolean {
  const location = useLocation();
  const navigation = useNavigation();
  const nextPath = navigation.location?.pathname || location.pathname;
  return (
    navigation.state === "loading" &&
    Boolean(navigation.location) &&
    !isAppPageSwitch(location.pathname, nextPath)
  );
}

export function shouldRevalidateAppLayout(input: {
  formMethod?: string | null;
  currentPathname: string;
  nextPathname: string;
}): boolean {
  const method = (input.formMethod || "GET").toUpperCase();
  if (method !== "GET") return true;
  if (input.currentPathname.startsWith("/app/billing") || input.nextPathname.startsWith("/app/billing")) {
    return true;
  }
  return false;
}

export type AppPendingKind =
  | "dashboard"
  | "campaigns"
  | "campaign"
  | "reports"
  | "tests"
  | "subscribers"
  | "integrations"
  | "settings"
  | "billing"
  | "setup"
  | "other";

export function appPendingKind(path: string): AppPendingKind {
  const pathname = appPathname(path);
  if (pathname === "/app") return "dashboard";
  if (pathname === "/app/campaigns") return "campaigns";
  if (pathname.startsWith("/app/campaigns/")) return "campaign";
  if (pathname.startsWith("/app/reports")) return "reports";
  if (pathname.startsWith("/app/ab-tests")) return "tests";
  if (pathname.startsWith("/app/subscribers")) return "subscribers";
  if (pathname.startsWith("/app/integrations")) return "integrations";
  if (pathname.startsWith("/app/settings")) return "settings";
  if (pathname.startsWith("/app/billing")) return "billing";
  if (pathname.startsWith("/app/setup")) return "setup";
  return "other";
}

export function appPageHeading(path: string): string {
  switch (appPendingKind(path)) {
    case "dashboard":
      return "Email Popup";
    case "campaigns":
      return "Campaigns";
    case "campaign":
      return "Campaign";
    case "reports":
      return "Reports";
    case "tests":
      return "Tests";
    case "subscribers":
      return "Subscribers";
    case "integrations":
      return "Integrations";
    case "settings":
      return "Settings";
    case "billing":
      return "Choose your plan";
    case "setup":
      return "Set up your first popup";
    default:
      return "Email Popup";
  }
}
