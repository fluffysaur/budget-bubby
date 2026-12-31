import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initAccent } from "./lib/accent";
import { refreshExchangeRates } from "./lib/currencyConverter";
import { initTapFeedback } from "./lib/delight/tapFeedback";
import "./index.css";

// Before the first paint, so the page never flashes the default colours.
initAccent();

// Warm the FX cache in the background (no-op if fetched in the last 24h).
void refreshExchangeRates();

// Every control gets a graded tap sound and haptic.
initTapFeedback();

const rootElement = document.getElementById("root");
if (rootElement) {
    createRoot(rootElement).render(
        <StrictMode>
            <App />
        </StrictMode>,
    );
}
