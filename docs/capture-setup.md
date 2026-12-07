# Auto Capture Setup

Card purchases go to the Budget Bubby **Inbox**, where you sort them. Nothing counts as spend until you confirm it.

## 1. One-time server setup

1. Apply `supabase/migrations/20261107110000_capture_inbox.sql`. Until it is applied, the Inbox stays hidden and Settings › Auto Capture shows "Needs database update".
2. Deploy the functions with `npm run deploy:functions`. This deploys `send-reminders` and `capture-expense`, both with `--no-verify-jwt`. No new secrets are needed.
3. Smoke test with a token from step 2.1 below:

    ```sh
    curl -i -X POST "https://<project-ref>.supabase.co/functions/v1/capture-expense" \
      -H "Authorization: Bearer bb_cap_…" \
      -H "Content-Type: application/json" \
      -d '{"amount":"S$1.00","merchant":"Test","source":"curl"}'
    ```

    Expect `201 {"status":"captured",…}`. Discard the test item in the Inbox.

## 2. iPhone (iOS 27 — Wallet & bank app notifications)

Requirements:

- iOS 27 or later.
- Cards are in Apple Wallet (for Apple Pay taps) and push notifications are enabled in your bank apps (for physical card taps, online payments, PayNow, and FAST).
- **No SMS and no email triggers on iPhone** — use Wallet and bank app notifications only.
- Variable property names (`Wallet Amount`, `Wallet Merchant`, `Wallet Card`, `Notification Title`, `Notification Body`, `Notification App`) can vary slightly by iOS version; double-check the exact names shown on your iPhone while setting up.

First, in Budget Bubby, go to Settings › **Auto Capture** › `New Token`. Copy the **token** and the **endpoint** URL. The token is shown only once.

### Option A: Apple Intelligence ("Describe a shortcut")

A vague prompt often produces a `Get Contents of URL` action without the HTTP method, `Authorization` header, or JSON body. Paste this explicit prompt into **Shortcuts** › **+** › **Describe a shortcut**, replacing `<endpoint>` and `YOUR_TOKEN` with your values:

```text
Create a personal automation shortcut with two triggers joined by "or": Wallet (Any Card) or Notification from my bank apps. Turn Automation on and Notify off.

If triggered by Wallet, use Get Contents of URL with Method POST to <endpoint>, Header Authorization set to "Bearer YOUR_TOKEN", and Request Body JSON with fields: amount = Wallet Amount, merchant = Wallet Merchant, card = Wallet Card, source = "wallet".

Otherwise (bank Notification), use Get Contents of URL with Method POST to <endpoint>, Header Authorization set to "Bearer YOUR_TOKEN", and Request Body JSON with fields: raw_text = Notification Body, title = Notification Title, app = Notification App.

Do not add Format Date or occurred_at.
```

If Apple Intelligence misses any part (for example the `POST` method, `Authorization` header, or a JSON field), tap **Describe a change** and ask it to fix the gap before tapping **Done**.

### Option B: Manual setup (without Apple Intelligence)

1. Open the **Shortcuts** app › **+** (or **Automation** › **+**).
2. Add two triggers joined by **"or"**:
    - **Wallet:** **Any Card** (and **Any** category/merchant).
    - **Notification:** your bank apps (for example `digibank`, `OCBC`, `UOB TMRW`, `Trust`, `GXS`, `MariBank`, `Citi`).
    - Turn **Automation** **on** and **Notify** **off**.
3. Add an **If** block checking whether the Wallet **Amount** has any value:
    - **If** Wallet **Amount** has any value → **Get Contents of URL**:
        - **URL:** the endpoint from Settings › Auto Capture.
        - **Method:** `POST`.
        - **Headers:** `Authorization` = `Bearer ` + your token (one space after "Bearer").
        - **Request Body:** `JSON` with these fields:
            - `amount` (Text) → Wallet **Amount**
            - `merchant` (Text) → Wallet **Merchant**
            - `card` (Text) → Wallet **Card**
            - `source` (Text) → `wallet`
    - **Otherwise** → **Get Contents of URL**:
        - **URL:** the same endpoint.
        - **Method:** `POST`.
        - **Headers:** `Authorization` = `Bearer ` + your token.
        - **Request Body:** `JSON` with these fields:
            - `raw_text` (Text) → Notification **Body**
            - `title` (Text) → Notification **Title**
            - `app` (Text) → Notification **App**
4. Do **not** add **Format Date** or `occurred_at` — the server records the capture time automatically (and parses timestamps from bank alert text when present).
5. Optional fallback, so a failed capture still gets logged:
    1. **Get Dictionary Value**: key `status` from **Contents of URL**.
    2. **If** Dictionary Value **does not have any value**:
        - **URL**: `https://<app-host>/expenses?action=new&amount=` Amount `&merchant=` Merchant. Run **URL Encode** on Merchant first if it can contain `&`.
        - **Open URLs**.
    3. **End If**.
6. Tap **Done**. Test with a small Apple Pay or bank-alert purchase. It should show up in the Inbox within a few seconds.

**Do not share this Shortcut**, because it contains your token. If you shared it by accident, revoke the token in Settings.

The fallback opens **Safari**, not the Home Screen app, because iOS keeps their storage separate. Sign in once in Safari so the fallback page is already logged in. If the phone is offline when you pay, neither path works, so log that purchase by hand.

Optional manual **Log Spend** Shortcut (for cash or cards without alerts): **Ask for Input** (Number, "Amount"), **Ask for Input** (Text, "Where?"), then **Get Contents of URL** (`POST`, `Authorization` header, `amount` and `merchant` JSON fields).

## 3. Android (MacroDroid — Google Wallet, Messages & bank apps)

One MacroDroid macro catches everything: Google Wallet taps, bank SMS (via Messages notifications), and bank app push alerts. The server infers the channel from the `app` name and merges duplicate alerts for the same purchase across Wallet, Messages, and bank apps.

> **Status:** the server reads the usual alert wording of Google Wallet, DBS/POSB (`digibank`, `PayLah!`), OCBC, UOB, Standard Chartered, Citibank, HSBC, Trust, GXS, MariBank, YouTrip, Revolut and Wise, plus generic card SMS. Citibank's credit card alert ("There was a charge of SGD … on your Card ending … by <merchant> …") and Google Wallet notifications are checked against real notifications. Test with a small payment and check the Inbox item before relying on it.

Requirements:

- Tap-to-pay purchase notifications are on in Google Wallet (Wallet › Settings › Notifications), and transaction alerts are on in your bank apps (push, SMS, or both).
- [MacroDroid](https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid) is installed and has **Notification access** (it asks on first use).
- Turn off battery optimisation for MacroDroid, or Android may stop it in the background.

Steps:

1. In Budget Bubby, go to Settings › **Auto Capture** › `New Token`. Copy the **token** and the **endpoint** URL. The token is shown only once.
2. In MacroDroid, tap **Add Macro**. Name it `Budget Bubby capture`.
3. **Trigger:** **Device Events** › **Notification Received**.
    - **Select Application(s):** pick **Google Wallet**, **Messages** (your SMS app), and your bank apps (for example `digibank`, `OCBC`, `UOB TMRW`, `Trust`, `GXS`, `MariBank`, `Citi`). If older Wallet alerts don't fire, also include **Google Play services**.
    - **Text Content:** choose **Matches**, check **Enable regular expression matching**, and paste this amount filter so non-payment notifications are skipped:

        ```text
        (?s).*(\$|SGD|USD|EUR|GBP|MYR|RM|€|£|¥)\s*\d.*
        ```

4. **Action:** **Connectivity** › **HTTP Request**.
    - **URL:** the endpoint from step 1. **Method:** `POST`.
    - **Header:** `Authorization` = `Bearer ` + your token (one space after "Bearer").
    - **Content Body:** set Data Type to `application/json` and paste this JSON (MacroDroid magic text uses curly braces `{...}`, not square brackets):

        ```json
        {
            "raw_text": "{notification}",
            "title": "{not_title}",
            "app": "{not_app_name}"
        }
        ```

5. **Constraint (optional):** add a Wi-Fi or "Connected to internet" constraint so a failed send isn't silent. Without a connection the purchase isn't captured, so log it by hand.
6. Save, then test with a small payment. It should show up in the Inbox within a few seconds. Discard the test item.

What the server does with `raw_text`:

- **Ignored** (`200 {"status":"ignored"}`, nothing added): OTPs and verification codes, declined or unsuccessful charges, and incoming money (received, credited, refunds, salary).
- **Captured:** the first amount with a currency (a bare `$` is SGD), the merchant or payee, the card/bank name, and any date/time in the message (read as Singapore time). All-caps merchant names are title-cased and `SQ *` prefixes are dropped. If no merchant is named, the item is called `<Bank> alert` so you can rename it in the Inbox.
- **Channel detection & title/app fallback:** `app` identifies whether the alert came from Google Wallet, Messages, or a bank app, and `title` + `app` act as fallbacks when `raw_text` doesn't name the bank or merchant. Multi-line notifications injected into JSON are handled automatically.
- **Cross-channel dedupe:** if another channel (such as Google Wallet and a bank app or SMS) sends the same amount and currency for one purchase within the dedupe window, they merge into a single Inbox item instead of creating duplicates.

If nothing arrives, check in this order: MacroDroid has Notification access, **Select Application(s)** includes the app that actually posts the alert, the **Text Content** regex has **Enable regular expression matching** checked, the token isn't revoked, and the phone was online.

**Do not share this macro**, because it contains your token. If you shared it by accident, revoke the token in Settings.

## 4. Other apps (Tasker, bank apps, etc.)

The endpoint isn't tied to any platform. Any app that can send an HTTP POST with JSON can use a token, for example Tasker or a custom webhook.

```
POST <endpoint>
Authorization: Bearer bb_cap_…
Content-Type: application/json

{
  "amount": "S$12.50",              // string or number; symbols like US$, ¥, RM are understood
  "currency": "SGD",                // optional ISO code, overrides the symbol
  "merchant": "GRAB*FOOD",          // required when sending explicit fields instead of raw_text
  "card": "DBS Altitude",           // optional
  "occurred_at": "2026-11-05T12:34:56+08:00",  // optional ISO-8601 ("timestamp" also accepted)
  "source": "android",              // optional label, a-z 0-9 _ -
  "raw_text": "Your DBS card ending 1234 was used for SGD12.50 …", // optional, up to 1000 chars; see section 3
  "title": "DBS digibank",          // optional notification title used with raw_text
  "sender": "DBS",                  // optional SMS sender used for bank fallback
  "app": "digibank"                 // optional notification app name used for bank fallback
}
```

| Response                                              | Meaning                                                                                                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `201 {"status":"captured"}`                           | Added to the Inbox                                                                                                                                                                                    |
| `200 {"status":"duplicate"}` / `{"status":"ignored"}` | Retry of the same purchase, the same purchase from another source, a refund, an ignored merchant, or a `raw_text` alert that isn't a charge (`reason`: `otp`, `declined`, `incoming`, `not_a_charge`) |
| `400` / `401` / `413` / `429` / `503`                 | Invalid body, bad or revoked token, body over 4 KB, rate limited (more than 10 a minute or 150 a day), database not ready                                                                             |

With `amount`, the server reads the first number and its currency. To send a whole notification or SMS instead, use `raw_text` as described in section 3. If neither `amount` nor `raw_text` gives an amount, the capture fails with `400`.
