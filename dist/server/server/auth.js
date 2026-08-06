import { createHmac, randomBytes } from "node:crypto";
import { runtime } from "./config.js";
const ABSOLUTE_SESSION_TTL = 8 * 60 * 60 * 1000;
const IDLE_SESSION_TTL = 30 * 60 * 1000;
const STATE_TTL = 10 * 60 * 1000;
export class AuthStore {
    store;
    constructor(store) {
        this.store = store;
    }
    createState(ip) {
        this.store.pruneExpiredAuth();
        const state = randomBytes(32).toString("base64url");
        this.store.putOAuthState(this.digest("oauth-state", state), this.digest("oauth-ip", ip), Date.now() + STATE_TTL);
        return state;
    }
    consumeState(state, ip) {
        return this.store.consumeOAuthState(this.digest("oauth-state", state), this.digest("oauth-ip", ip));
    }
    createSession(user, access) {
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
    get(id) {
        if (!id)
            return undefined;
        const hash = this.digest("session", id);
        const stored = this.store.getSession(hash);
        if (!stored)
            return undefined;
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
    updateAccess(id, access) {
        const hash = this.digest("session", id);
        const stored = this.store.getSession(hash);
        if (!stored)
            return;
        this.store.touchSession(hash, access, Date.now(), stored.expiresAt);
    }
    delete(id) {
        if (id)
            this.store.deleteSession(this.digest("session", id));
    }
    csrf(sessionId) {
        return this.digest("csrf", sessionId);
    }
    digest(purpose, value) {
        return createHmac("sha256", runtime.sessionSecret).update(`${purpose}\0${value}`).digest("base64url");
    }
}
//# sourceMappingURL=auth.js.map