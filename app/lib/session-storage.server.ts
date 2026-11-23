import { Session } from "@shopify/shopify-api";
import supabase from "../db.server";
import { cacheMayStore } from "./cache-generation";

type SessionRow = {
  id: string;
  shop: string;
  state: string;
  is_online: boolean;
  scope: string | null;
  expires: string | null;
  access_token: string;
  user_id: number | string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  account_owner: boolean | null;
  locale: string | null;
  collaborator: boolean | null;
  email_verified: boolean | null;
  refresh_token: string | null;
  refresh_token_expires: string | null;
};

function toSession(row: SessionRow): Session {
  const session = new Session({
    id: row.id,
    shop: row.shop,
    state: row.state,
    isOnline: row.is_online,
    scope: row.scope ?? undefined,
    expires: row.expires ? new Date(row.expires) : undefined,
    accessToken: row.access_token,
  });

  if (row.refresh_token) {
    session.refreshToken = row.refresh_token;
  }
  if (row.refresh_token_expires) {
    session.refreshTokenExpires = new Date(row.refresh_token_expires);
  }
  if (row.is_online && row.user_id != null) {
    session.onlineAccessInfo = {
      associated_user: {
        id: Number(row.user_id),
        first_name: row.first_name ?? "",
        last_name: row.last_name ?? "",
        email: row.email ?? "",
        account_owner: Boolean(row.account_owner),
        locale: row.locale ?? "en",
        collaborator: Boolean(row.collaborator),
        email_verified: Boolean(row.email_verified),
      },
    } as Session["onlineAccessInfo"];
  }

  return session;
}

function fromSession(session: Session): SessionRow {
  const user = session.onlineAccessInfo?.associated_user;
  return {
    id: session.id,
    shop: session.shop,
    state: session.state,
    is_online: session.isOnline,
    scope: session.scope ?? null,
    expires: session.expires ? session.expires.toISOString() : null,
    access_token: session.accessToken ?? "",
    user_id: user?.id ?? null,
    first_name: user?.first_name ?? null,
    last_name: user?.last_name ?? null,
    email: user?.email ?? null,
    account_owner: user?.account_owner ?? false,
    locale: user?.locale ?? null,
    collaborator: user?.collaborator ?? false,
    email_verified: user?.email_verified ?? false,
    refresh_token: session.refreshToken ?? null,
    refresh_token_expires: session.refreshTokenExpires
      ? session.refreshTokenExpires.toISOString()
      : null,
  };
}

const SESSION_CACHE_MS = 15_000;
const sessionCache = new Map<string, { session: Session; storedAt: number }>();
let sessionGeneration = 0;

function rememberSession(session: Session, generation: number) {
  if (!cacheMayStore(generation, sessionGeneration)) return;
  sessionCache.set(session.id, { session, storedAt: Date.now() });
}

function forgetSession(id: string) {
  sessionCache.delete(id);
}

export function clearSessionCache() {
  sessionGeneration += 1;
  sessionCache.clear();
}

export class SupabaseSessionStorage {
  async storeSession(session: Session): Promise<boolean> {
    const generation = sessionGeneration;
    const { error } = await supabase
      .from("shopify_sessions")
      .upsert(fromSession(session), { onConflict: "id" });
    if (error) {
      console.error("storeSession", error);
      return false;
    }
    rememberSession(session, generation);
    return true;
  }

  async loadSession(id: string): Promise<Session | undefined> {
    const generation = sessionGeneration;
    const cached = sessionCache.get(id);
    if (cached && Date.now() - cached.storedAt < SESSION_CACHE_MS && cacheMayStore(generation, sessionGeneration)) {
      return cached.session;
    }
    const { data, error } = await supabase
      .from("shopify_sessions")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      console.error("loadSession", error);
      return undefined;
    }
    if (!cacheMayStore(generation, sessionGeneration)) return undefined;
    if (!data) {
      forgetSession(id);
      return undefined;
    }
    const session = toSession(data as SessionRow);
    rememberSession(session, generation);
    return session;
  }

  async deleteSession(id: string): Promise<boolean> {
    const { error } = await supabase.from("shopify_sessions").delete().eq("id", id);
    if (error) {
      console.error("deleteSession", error);
      return false;
    }
    clearSessionCache();
    return true;
  }

  async deleteSessions(ids: string[]): Promise<boolean> {
    if (ids.length === 0) return true;
    const { error } = await supabase.from("shopify_sessions").delete().in("id", ids);
    if (error) {
      console.error("deleteSessions", error);
      return false;
    }
    clearSessionCache();
    return true;
  }

  async findSessionsByShop(shop: string): Promise<Session[]> {
    const { data, error } = await supabase
      .from("shopify_sessions")
      .select("*")
      .eq("shop", shop);
    if (error) {
      console.error("findSessionsByShop", error);
      return [];
    }
    return (data ?? []).map((row) => toSession(row as SessionRow));
  }
}
