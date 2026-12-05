# 📅 Quick Calendar — Highlight to Google Calendar

A Chrome extension that works like the Google Translate bubble, but for dates: **highlight** a date or time on any page (an email, a university website, a chat) → a 📅 button appears → check the details → **Add to calendar**.

![Left: basic detection. Right: after AI auto-fill](docs/demo-ai.png)

- Understands **English and Vietnamese**: `Dec 10, 2026 3–4:30pm`, `next Friday`, `tomorrow 9am`, `31/3/2027`, `14h30 thứ 6 tuần sau`, `2h chiều mai`, `ngày 20 tháng 12`…
- Picks up the **title** and **location** (`at …`, `Location: …`, `Room …`, Google Meet / Zoom / Teams links).
- **Select just the date** (e.g. `31/3/2027` in a deadline table) and it reads the surrounding context (table row, column headers, nearest heading, page title) to build a meaningful title.
- **No login, no server.** The extension opens Google Calendar's own "create event" page with the fields pre-filled. You click **Save** there.

## ✨ AI auto-fill (Gemini, optional)

With a free Gemini API key, the extension sends the selection and its surrounding text to Gemini, which returns a structured event:

- **Title:** `MSc AI application deadline (Round 3) – University of Edinburgh`
- **Time:** `12:00`, because the page says "applications close at 12:00 noon"
- **Description:** what to submit, plus the original quote and the page link

The form opens instantly with the rule-based result. About 1–2 seconds later the AI updates it, and changed fields flash purple. Fields you have already edited are never overwritten.

**Enable it:**
1. Get a free key at https://aistudio.google.com/apikey (sign in with Google → *Create API key*).
2. Click the extension icon → **Settings** → paste the key into **Gemini API key** → click **Test AI**.
3. Optional: tick **Open Google Calendar right after filling in**. Then the flow is just highlight → right-click → Save.

The default model is `gemini-3.5-flash-lite` (fast, cheap, has a free tier). You can change it in Settings if Google renames its models.

**Privacy:** with AI on, the selected text and up to ~3,000 characters around it are sent to Google's Gemini API. On the free tier Google may use this data to improve its products, so **don't use AI on sensitive emails or documents**. With AI off, everything runs locally. The API key is stored in `chrome.storage.local` on your device and is never synced.

*Why not Chrome's built-in Gemini Nano?* It doesn't support Vietnamese yet, and it needs a powerful machine (22 GB free disk space plus a GPU with more than 4 GB VRAM, or 16 GB RAM).

## Install (about 1 minute)

1. Download and **unzip** the project (on GitHub: **Code → Download ZIP**).
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the folder that contains `manifest.json`. If unzipping created a nested folder, pick the inner one.
5. **Reload any open tabs** so the extension can run on them.

Works in Chrome, Edge, Brave and other Chromium-based browsers.

## Usage

| Method | How |
|---|---|
| Bubble | Highlight text with a date/time → click 📅 |
| Right-click | Highlight → right-click → **Add to Google Calendar** |
| Shortcut | Highlight → `Alt+Shift+C` (change it at `chrome://extensions/shortcuts`) |
| Paste | Click the toolbar icon → paste text → **Detect** |

**Settings** (in the popup):
- Turn the 📅 button on or off.
- Show the button even when no date is detected. By default it only appears when a date or time is found, so it stays out of your way.
- Choose a Google account if you're signed into several (email or index 0, 1, 2…).
- Set the default duration for events without an end time.

## Detection rules

- Numeric dates are read as **day/month** (`5/12` = 5 December), as in most of the world outside the US.
- If the year is missing, the current year is used. If that date is more than 30 days in the past, next year is used.
- `1`–`5` o'clock with no am/pm is treated as **afternoon** ("meeting at 2" → 14:00).
- `Friday` = the nearest Friday (including today). `next Friday` = Friday of next week.
- No time → **all-day** event. A time but no date → **today**, and the form shows a warning.

Every field can be edited in the form before adding.

## Limitations

- **Google Docs** and other canvas-rendered pages don't expose the selection to mouse events. Use right-click or paste into the popup instead.
- In Chrome's **PDF viewer**, right-click opens Google Calendar directly without showing the form.
- Recurring events ("every Tuesday") aren't supported. Set the repeat in Google Calendar after it opens.

## Project structure

```
manifest.json    Extension config (Manifest V3)
parser.js        Rule-based date/time/title/location detection (EN + VI) + Google Calendar link builder
ai.js            Gemini API call: prompt, JSON schema, output validation, friendly errors
ui.js            Shared event form
content.js       In-page 📅 bubble + form (Shadow DOM) + context extraction
background.js    Context menu, shortcut, AI requests, opening tabs
popup.*          Toolbar popup: paste text + settings
test/            Tests
```

## How it works

1. **Context extraction** (`content.js`): from the selection, collect the table row and column headers, the surrounding paragraph, the nearest heading above it and the page title.
2. **Rule-based parser** (`parser.js`): regex-based detection of dates, times, ranges and relative expressions in English and Vietnamese (diacritics are normalised first). The result is shown instantly.
3. **LLM refinement** (`ai.js`, optional): Gemini receives the selection and context and must answer in a fixed **JSON schema**. The output is validated (date and time formats) before it touches the form. If the AI fails, the rule-based result stays.
4. **Calendar link**: an event-template URL with the browser's time zone, so no OAuth is needed.

## Tests

```bash
node test/parser.test.js   # parser + context-based titles
node test/ai.test.js       # Gemini call (mocked, no key needed)
```

## License

MIT
