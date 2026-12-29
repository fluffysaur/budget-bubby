import React from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw, CheckCircle2, X } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { pop } from "../../lib/motion";

export const PWAUpdateToast: React.FC = () => {
    const {
        offlineReady: [offlineReady, setOfflineReady],
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        onRegistered(r) {
            console.log("SW Registered:", r);
        },
        onRegisterError(error) {
            console.error("SW registration error", error);
        },
    });

    const close = () => {
        setOfflineReady(false);
        setNeedRefresh(false);
    };

    const isVisible = needRefresh || offlineReady;

    return (
        <AnimatePresence>
            {isVisible && (
                <m.aside
                    key="pwa-update-toast"
                    aria-label="Application update notification"
                    {...pop}
                    className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 z-50 max-w-sm rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-4 shadow-cute-lg"
                >
                    <div className="flex items-start gap-3">
                        <div className="shrink-0 mt-0.5">
                            {needRefresh ? (
                                <div className="p-1.5 rounded-lg border border-(--border-ink) bg-(--pastel-mint-light) text-(--accent-mint-ink)">
                                    <RefreshCw className="w-4 h-4 animate-spin" />
                                </div>
                            ) : (
                                <div className="p-1.5 rounded-lg border border-(--border-ink) bg-(--pastel-mint-light) text-(--accent-mint-ink)">
                                    <CheckCircle2 className="w-4 h-4" />
                                </div>
                            )}
                        </div>

                        <div className="flex-1 pr-2">
                            <p className="text-sm font-bold text-(--text-ink) font-display">
                                {needRefresh ? "Update ready" : "Offline ready"}
                            </p>

                            {needRefresh && (
                                <div className="mt-3 flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            updateServiceWorker(true)
                                        }
                                        className="px-3 py-1.5 text-xs font-bold text-(--text-on-pastel) bg-(--pastel-mint) hover:bg-(--pastel-mint-dark) border-2 border-(--border-ink) rounded-xl shadow-cute-sm active:translate-x-0.5 active:translate-y-0.5 transition-press cursor-pointer"
                                    >
                                        Update
                                    </button>
                                    <button
                                        type="button"
                                        onClick={close}
                                        className="px-3 py-1.5 text-xs font-bold text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-cream) rounded-xl transition-colors cursor-pointer"
                                    >
                                        Later
                                    </button>
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={close}
                            className="relative text-(--text-faint) hover:text-(--text-ink) p-1 rounded-md after:absolute after:-inset-2.5 after:content-[''] transition-colors cursor-pointer"
                            aria-label="Dismiss"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </m.aside>
            )}
        </AnimatePresence>
    );
};
