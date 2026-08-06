import { createHmac, randomBytes } from "node:crypto";
import type { GuildAccess, SessionUser } from "../shared/types.js";
import { runtime } from "./config.js";
import type { Store } from "./store.js";

export interface Session {
  id: string;
  user: SessionUser;
  csrfToken: string;
  access: Record<string, GuildAccess>;
  expiresAt: number;
}

const ABSOLUTE_SESSION_TTL = 8 * 60 * 60 * 1000;
const IDLE_SESSION_TTL = 30 * 60 * 1000;
const STATE_TTL = 10 * 60 * 1000;

export class AuthStore {
  constructor(private readonly store: Store) {}

  createState(ip: string): string {
    this.store.pruneExpiredAuth();
    const state = randomBytes(32).toString("base64url");
    this.store.putOAuthState(this.digest("oauth-state", state), this.digest("oauth-ip", ip), Date.now() + STATE_TTL);
    return state;
  }

  consumeState(state: string, ip: string): boolean {
    return this.store.consumeOAuthState(this.digest("oauth-state", state), this.digest("oauth-ip", ip));
  }

  createSession(user: SessionUser, access: Record<string, GuildAccess>): Session {
    this.store.pruneExpiredAuth();
    const id = randomBytes(32).toString("base64url");
    const now = Date.now();
    const expiresAt = now + IDLE_SESSION_TTL;
    this.store.putSession({
      sessionHash: this.digest("session", id),
      user,
      access,
      createdAt: now,
      lastSeenAt: now,
      expiresAt,
    });
    return { id, user: structuredClone(user), csrfToken: this.csrf(id), access: structuredClone(access), expiresAt };
  }

  get(id?: string): Session | undefined {
    if (!id) return undefined;
    const hash = this.digest("session", id);
    const stored = this.store.getSession(hash);
    if (!stored) return undefined;
    const now = Date.now();
    const absoluteExpiry = stored.createdAt + ABSOLUTE_SESSION_TTL;
    if (absoluteExpiry <= now || stored.expiresAt <= now) {
      this.store.deleteSession(hash);
      return undefined;
    }
    const expiresAt = Math.min(absoluteExpiry, now + IDLE_SESSION_TTL);
    this.store.touchSession(hash, stored.access, now, expiresAt);
    return {
      id,
      user: structuredClone(stored.user),
      csrfToken: this.csrf(id),
      access: structuredClone(stored.access),
      expiresAt,
    };
  }

  updateAccess(id: string, access: Record<string, GuildAccess>): void {
    const hash = this.digest("session", id);
    const stored = this.store.getSession(hash);
    if (!stored) return;
    this.store.touchSession(hash, access, Date.now(), stored.expiresAt);
  }

  delete(id?: string): void {
    if (id) this.store.deleteSession(this.digest("session", id));
  }

  private csrf(sessionId: string): string {
    return this.digest("csrf", sessionId);
  }

  private digest(purpose: string, value: string): string {
    return createHmac("sha256", runtime.sessionSecret).update(`${purpose}\0${value}`).digest("base64url");
  }
}
