/**
 * Settings > General: theme, sound effects and haptic feedback.
 */

import { Moon, Sun, Vibrate, Volume2 } from "lucide-react";
import { useHousehold } from "../../context/HouseholdContext";
import { playChaChingSound } from "../../lib/soundEffects";
import { haptics } from "../../lib/haptics";
import type { NotificationPrefsState } from "../../hooks/useNotificationPrefs";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { SwitchButton } from "../ui/Switch";
import { SettingsGroup, SettingsRow } from "./SettingsRow";

export interface GeneralSettingsSectionProps {
    notif: NotificationPrefsState;
}

export function GeneralSettingsSection({ notif }: GeneralSettingsSectionProps) {
    const { theme, toggleTheme } = useHousehold();
    const { prefs, update, errorMessage, clearError } = notif;
    const hasVibrate =
        typeof navigator !== "undefined" && "vibrate" in navigator;
    const hapticsOn = prefs.haptics_enabled ?? true;
    const isDark = theme === "dark";

    return (
        <div className="space-y-3" data-testid="settings-general">
            {errorMessage && (
                <Alert variant="danger" onClose={clearError}>
                    {errorMessage}
                </Alert>
            )}

            <SettingsGroup>
                <SettingsRow
                    icon={
                        isDark ? (
                            <Moon className="h-4 w-4" strokeWidth={2.5} />
                        ) : (
                            <Sun className="h-4 w-4" strokeWidth={2.5} />
                        )
                    }
                    wash="bg-(--wash-transport)"
                    title="Dark Mode"
                    hint={`${isDark ? "Dark" : "Light"} theme`}
                    control={
                        <SwitchButton
                            checked={isDark}
                            onChange={() => toggleTheme()}
                            label="Toggle dark mode"
                            testId="toggle-theme"
                        />
                    }
                />
                <SettingsRow
                    icon={<Volume2 className="h-4 w-4" strokeWidth={2.5} />}
                    wash="bg-(--wash-food)"
                    title="Sound Effects"
                    hint="Chime on log, alert sounds"
                    control={
                        <>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="hidden sm:inline-flex"
                                onClick={() => playChaChingSound()}
                                title="Play test audio chime"
                            >
                                Play
                            </Button>
                            <SwitchButton
                                checked={prefs.sound_enabled}
                                onChange={(next) =>
                                    void update({ sound_enabled: next })
                                }
                                label="Toggle sound effects"
                                testId="toggle-sound-enabled"
                            />
                        </>
                    }
                />
                {hasVibrate && (
                    <SettingsRow
                        icon={<Vibrate className="h-4 w-4" strokeWidth={2.5} />}
                        wash="bg-(--wash-fun)"
                        title="Haptic Feedback"
                        hint="Vibrate on actions"
                        control={
                            <>
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    className="hidden sm:inline-flex"
                                    onClick={() => haptics.celebrate()}
                                    title="Test haptic vibration"
                                >
                                    Vibrate
                                </Button>
                                <SwitchButton
                                    checked={hapticsOn}
                                    onChange={(next) =>
                                        void update({ haptics_enabled: next })
                                    }
                                    label="Toggle haptic feedback"
                                    testId="toggle-haptics-enabled"
                                />
                            </>
                        }
                    />
                )}
            </SettingsGroup>
        </div>
    );
}
