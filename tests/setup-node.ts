// Lightweight setup for pure Node unit tests (no jsdom / jest-dom overhead).
// Polyfill localStorage for Node 22+ where --localstorage-file may not be configured.
if (
    typeof globalThis.localStorage === "undefined" ||
    typeof globalThis.localStorage.clear !== "function"
) {
    const store = new Map<string, string>();
    const storageMock: Storage = {
        get length() {
            return store.size;
        },
        clear() {
            store.clear();
        },
        getItem(key: string) {
            return store.has(key) ? store.get(key)! : null;
        },
        key(index: number) {
            return Array.from(store.keys())[index] ?? null;
        },
        removeItem(key: string) {
            store.delete(key);
        },
        setItem(key: string, value: string) {
            store.set(key, String(value));
        },
    };

    Object.defineProperty(globalThis, "localStorage", {
        value: storageMock,
        writable: true,
        configurable: true,
    });
}
