/**
 * Counts sound and haptic cues, so the tap listener can tell whether a
 * control already made its own and only fill in what is missing.
 */

let sound = 0;
let haptic = 0;

export function markSoundCue(): void {
    sound++;
}

export function markHapticCue(): void {
    haptic++;
}

export function cueCounts(): { sound: number; haptic: number } {
    return { sound, haptic };
}
