import { useLocation, useNavigation } from "react-router";

export function appPathname(path: string): string {
  const withoutHash = path.split("#")[0] || "/app";
  const pathname = withoutHash.split("?")[0] || "/app";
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

/** In-app destination for a clicked link. Query-only hrefs stay on the current path. */
export function inAppDestination(
  href: string,
  currentPath: string,
): { pathname: string; search: string } | null {
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("javascript:")) {
    return null;
  }
  let pathname = "";
  let search = "";
  if (/^https?:\/\//i.test(href)) {
    try {
      const url = new URL(href);
      pathname = url.pathname;
      search = url.search;
    } catch {
      return null;
    }
  } else if (href.startsWith("?")) {
    pathname = currentPath;
    search = href.startsWith("?") ? href : `?${href}`;
  } else {
    const [path, query] = href.split("?");
    pathname = path || currentPath;
    search = query ? `?${query}` : "";
  }
  pathname = pathname.split("#")[0] || pathname;
  if (!pathname.startsWith("/app")) return null;
  return { pathname, search };
}

export function isAppPageSwitch(currentPath: string, nextPath: string): boolean {
  return appPathname(currentPath) !== appPathname(nextPath);
}

export type PendingClick = {
  pathname: string;
  search: string;
  origin: string;
};

/** Remember a sidebar or breadcrumb click without replacing an in-flight origin. */
export function rememberInAppClick(
  current: PendingClick | null,
  href: string,
  originPath: string,
): PendingClick | null {
  const origin = current?.origin ?? originPath;
  const next = inAppDestination(href, origin);
  if (!next) return current;
  if (!isAppPageSwitch(origin, next.pathname)) return null;
  return { pathname: next.pathname, search: next.search, origin };
}

export function resolvePendingShell(input: {
  locationPathname: string;
  navigationState: "idle" | "loading" | "submitting";
  navigationPathname?: string | null;
  navigationSearch?: string | null;
  clicked: PendingClick | null;
  /** True after this click's loader has already finished. */
  sawLoading?: boolean;
}): { pathname: string; search: string } | null {
  const returnedHome =
    input.sawLoading === true &&
    input.navigationState === "idle" &&
    Boolean(input.clicked) &&
    !isAppPageSwitch(input.clicked?.origin || "", input.locationPathname) &&
    isAppPageSwitch(input.locationPathname, input.clicked?.pathname || "");
  if (returnedHome) return null;
  const inFlight =
    input.navigationState !== "idle" && input.navigationPathname
      ? { pathname: input.navigationPathname, search: input.navigationSearch || "" }
      : null;
  const origin = input.clicked?.origin ?? input.locationPathname;
  const leftOrigin = Boolean(input.clicked) && isAppPageSwitch(input.clicked?.origin || origin, input.locationPathname);
  const arrived =
    input.navigationState === "idle" &&
    Boolean(input.clicked) &&
    (leftOrigin || !isAppPageSwitch(input.locationPathname, input.clicked?.pathname || input.locationPathname));
  const inFlightSwitch = Boolean(inFlight && isAppPageSwitch(origin, inFlight.pathname));
  const destination = arrived ? null : inFlightSwitch && inFlight ? inFlight : input.clicked;
  if (!destination || !isAppPageSwitch(origin, destination.pathname)) return null;
  return { pathname: destination.pathname, search: destination.search };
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
      return "Usage billing";
    case "setup":
      return "Set up your first popup";
    default:
      return "Email Popup";
  }
}
