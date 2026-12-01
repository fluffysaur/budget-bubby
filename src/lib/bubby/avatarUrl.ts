/** Only explicit HTTP(S) or root-relative image paths render an `<img>`. */
export function isImageAvatarUrl(url?: string | null): url is string {
    return Boolean(
        url &&
            (url.startsWith("http://") ||
                url.startsWith("https://") ||
                url.startsWith("/")),
    );
}
