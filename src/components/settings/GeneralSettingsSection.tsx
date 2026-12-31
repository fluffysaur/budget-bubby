/**
 * Settings > General: theme, colours, sound effects and haptic feedback.
 */

import { useState } from "react";
import { Moon, Music, Palette, Sun, Vibrate, Volume2 } from "lucide-react";
import { useHousehold } from "../../context/HouseholdContext";
import { emitAppEvent } from "../../lib/appEvents";
import {
    playChaChingSound,
    playTabPop,
    readUiTapSoundsPreference,
    setUiTapSoundsEnabled,
} from "../../lib/soundEffects";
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
    const [uiTapSounds, setUiTapSounds] = useState<boolean>(() =>
        readUiTapSoundsPreference(),
    );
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
                    icon={isDark ? Moon : Sun}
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
                    icon={Palette}
                    title="Colours"
                    hint="My Bubby and App Theme"
                    control={
                        <Button
                            variant="secondary"
                            size="sm"
                            aria-label="Change colours"
                            onClick={() => emitAppEvent("colours:open", {})}
                        >
                            Change
                        </Button>
                    }
                />
                <SettingsRow
                    icon={Volume2}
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
                <SettingsRow
                    icon={Music}
                    title="UI Tap Sounds"
                    hint="Everyday taps and switches"
                    control={
                        <SwitchButton
                            checked={prefs.sound_enabled && uiTapSounds}
                            disabled={!prefs.sound_enabled}
                            onChange={(next) => {
                                setUiTapSounds(next);
                                setUiTapSoundsEnabled(next);
                                if (next) playTabPop();
                            }}
                            label="Toggle UI tap sounds"
                            testId="toggle-ui-tap-sounds"
                        />
                    }
                />
                {hasVibrate && (
                    <SettingsRow
                        icon={Vibrate}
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
