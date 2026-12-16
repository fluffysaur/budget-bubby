/**
 * Clears client-side auth-sensitive secrets (BYOK AI keys, OpenRouter PKCE state)
 * on sign-out and unauthenticated boot.
 */

import { clearOpenRouterAuthState } from "../services/ai/openrouterAuth";
import { clearAllProviderApiKeys } from "../services/ai/providers";

export function clearClientAuthSensitiveStorage(): void {
    clearAllProviderApiKeys();
    clearOpenRouterAuthState();
}
