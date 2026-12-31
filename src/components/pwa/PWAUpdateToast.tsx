import React from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw, CheckCircle2, X } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { pop } from "../../lib/motion";
import { Button } from "../ui/Button";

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
                    className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 z-50 max-w-sm rounded-[22px] border border-(--border-slab) bg-(--bg-card) p-4 shadow-dock"
                >
                    <div className="flex items-start gap-3">
                        <div className="shrink-0 mt-0.5">
                            {needRefresh ? (
                                <div className="p-1.5 rounded-full bg-(--tone-ok-bg) text-(--tone-ok-text)">
                                    <RefreshCw className="w-4 h-4 animate-spin" />
                                </div>
                            ) : (
                                <div className="p-1.5 rounded-full bg-(--tone-ok-bg) text-(--tone-ok-text)">
                                    <CheckCircle2 className="w-4 h-4" />
                                </div>
                            )}
                        </div>

                        <div className="flex-1 pr-2">
                            <p className="text-sm font-semibold text-(--text-ink) font-display">
                                {needRefresh ? "Update ready" : "Offline ready"}
                            </p>

                            {needRefresh && (
                                <div className="mt-3 flex items-center gap-2">
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() =>
                                            updateServiceWorker(true)
                                        }
                                    >
                                        Update
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={close}
                                    >
                                        Later
                                    </Button>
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
