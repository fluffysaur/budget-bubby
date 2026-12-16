import { useEffect } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import type { Session, AuthChangeEvent } from "@supabase/supabase-js";
import {
    QUERY_CACHE_STORAGE_KEY,
    QUERY_CACHE_USER_STORAGE_KEY,
} from "../../lib/queryPersistence";
import { queryClient } from "../../lib/queryClient";
import {
    getProviderApiKey,
    setProviderApiKey,
} from "../../services/ai/providers";
import { OPENROUTER_PKCE_STORAGE_KEY } from "../../services/ai/openrouterAuth";

const mockAuthState = vi.hoisted(() => ({
    getSession: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
    rpc: vi.fn(),
    callback: null as
        | ((event: AuthChangeEvent, session: Session | null) => void)
        | null,
}));

vi.mock("../../services/supabaseClient", () => ({
    isSupabaseConfigured: () => true,
    supabase: {
        auth: {
            getSession: mockAuthState.getSession,
            signOut: mockAuthState.signOut,
            onAuthStateChange: mockAuthState.onAuthStateChange,
        },
        rpc: mockAuthState.rpc,
    },
}));

import {
    AuthProvider,
    useAuth,
    type AuthContextValue,
} from "../AuthContext";

function ContextProbe({
    onChange,
}: {
    onChange: (value: AuthContextValue) => void;
}) {
    const auth = useAuth();
    useEffect(() => {
        onChange(auth);
    }, [auth, onChange]);
    return null;
}

function seedSensitiveClientStorage() {
    localStorage.setItem(QUERY_CACHE_STORAGE_KEY, '{"cached":true}');
    localStorage.setItem(QUERY_CACHE_USER_STORAGE_KEY, "user-1");
    setProviderApiKey("openrouter", "sk-or-test-key");
    setProviderApiKey("anthropic", "sk-ant-test-key");
    sessionStorage.setItem(OPENROUTER_PKCE_STORAGE_KEY, '{"verifier":"v1"}');
    queryClient.setQueryData(["finance", "test"], { ok: true });
}

describe("AuthContext storage & session hardening", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        queryClient.clear();
        vi.clearAllMocks();
        mockAuthState.callback = null;
        mockAuthState.signOut.mockResolvedValue({ error: null });
        mockAuthState.rpc.mockResolvedValue({ data: null, error: null });
        mockAuthState.onAuthStateChange.mockImplementation((cb) => {
            mockAuthState.callback = cb;
            return {
                data: {
                    subscription: { unsubscribe: vi.fn() },
                },
            };
        });
    });

    it("clears persisted query cache, AI keys, and PKCE state when getSession() returns null", async () => {
        seedSensitiveClientStorage();
        mockAuthState.getSession.mockResolvedValue({
            data: { session: null },
        });

        const authRef: { current: AuthContextValue | null } = { current: null };
        render(
            <AuthProvider>
                <ContextProbe
                    onChange={(value) => {
                        authRef.current = value;
                    }}
                />
            </AuthProvider>,
        );

        await waitFor(() => {
            expect(authRef.current?.authLoading).toBe(false);
        });

        expect(localStorage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
        expect(localStorage.getItem(QUERY_CACHE_USER_STORAGE_KEY)).toBeNull();
        expect(getProviderApiKey("openrouter")).toBe("");
        expect(getProviderApiKey("anthropic")).toBe("");
        expect(sessionStorage.getItem(OPENROUTER_PKCE_STORAGE_KEY)).toBeNull();
        expect(queryClient.getQueryData(["finance", "test"])).toBeUndefined();
    });

    it("preserves demo mode state when getSession() returns null during active demo PIN session", async () => {
        sessionStorage.setItem("budget_buddy_demo_pin", "true");
        queryClient.setQueryData(["finance", "demo"], { demo: true });
        mockAuthState.getSession.mockResolvedValue({
            data: { session: null },
        });

        const authRef: { current: AuthContextValue | null } = { current: null };
        render(
            <AuthProvider>
                <ContextProbe
                    onChange={(value) => {
                        authRef.current = value;
                    }}
                />
            </AuthProvider>,
        );

        await waitFor(() => {
            expect(authRef.current?.authLoading).toBe(false);
        });

        expect(authRef.current?.isDemoMode).toBe(true);
        expect(queryClient.getQueryData(["finance", "demo"])).toEqual({
            demo: true,
        });
    });

    it("clears persisted query cache, AI keys, and PKCE state on signOut()", async () => {
        const fakeSession = {
            user: { id: "user-1", email: "member@example.test" },
        } as unknown as Session;
        mockAuthState.getSession.mockResolvedValue({
            data: { session: fakeSession },
        });

        const authRef: { current: AuthContextValue | null } = { current: null };
        render(
            <AuthProvider>
                <ContextProbe
                    onChange={(value) => {
                        authRef.current = value;
                    }}
                />
            </AuthProvider>,
        );

        await waitFor(() => {
            expect(authRef.current?.isAuthenticated).toBe(true);
        });

        seedSensitiveClientStorage();
        await authRef.current?.signOut();

        expect(mockAuthState.signOut).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
        expect(localStorage.getItem(QUERY_CACHE_USER_STORAGE_KEY)).toBeNull();
        expect(getProviderApiKey("openrouter")).toBe("");
        expect(getProviderApiKey("anthropic")).toBe("");
        expect(sessionStorage.getItem(OPENROUTER_PKCE_STORAGE_KEY)).toBeNull();
        expect(queryClient.getQueryData(["finance", "test"])).toBeUndefined();
    });

    it("clears persisted query cache, AI keys, and PKCE state on SIGNED_OUT auth state change", async () => {
        const fakeSession = {
            user: { id: "user-1", email: "member@example.test" },
        } as unknown as Session;
        mockAuthState.getSession.mockResolvedValue({
            data: { session: fakeSession },
        });

        const authRef: { current: AuthContextValue | null } = { current: null };
        render(
            <AuthProvider>
                <ContextProbe
                    onChange={(value) => {
                        authRef.current = value;
                    }}
                />
            </AuthProvider>,
        );

        await waitFor(() => {
            expect(authRef.current?.isAuthenticated).toBe(true);
        });

        seedSensitiveClientStorage();
        mockAuthState.callback?.("SIGNED_OUT", null);

        await waitFor(() => {
            expect(authRef.current?.isAuthenticated).toBe(false);
        });

        expect(localStorage.getItem(QUERY_CACHE_STORAGE_KEY)).toBeNull();
        expect(localStorage.getItem(QUERY_CACHE_USER_STORAGE_KEY)).toBeNull();
        expect(getProviderApiKey("openrouter")).toBe("");
        expect(getProviderApiKey("anthropic")).toBe("");
        expect(sessionStorage.getItem(OPENROUTER_PKCE_STORAGE_KEY)).toBeNull();
        expect(queryClient.getQueryData(["finance", "test"])).toBeUndefined();
    });
});
