import { useMediaQuery } from "./useMediaQuery";

/** True below Tailwind's `md`, where the bottom bar replaces the sidebar. */
export function usePhoneLayout(): boolean {
    return useMediaQuery("(max-width: 767.98px)");
}
