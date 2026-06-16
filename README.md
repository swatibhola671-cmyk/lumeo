# Lumeo AI Studio

A working AI image & video generation website, in the style of Pixverse:
a marketing landing page plus a "Studio" page where visitors type a prompt
and get back a real AI-generated image or video.

The frontend is plain HTML/CSS/JS (no build step). The backend is a small
Node/Express server that securely calls the [Replicate](https://replicate.com)
API on your behalf, so your API key never reaches the browser.

```
lumeo/
├── server.js              # Express server + Replicate API proxy
├── package.json
├── .env.example            # copy to .env and add your key
└── public/
    ├── index.html           # landing page
    ├── studio.html          # the generator UI
    ├── css/style.css
    └── js/
        ├── main.js          # landing page filmstrip
        └── studio.js         # generation logic, polling, history
```

---

## 1. Prerequisites

- **Node.js 18 or newer** (needed for the built-in `fetch`). Check with:
  ```bash
  node -v
  ```
  If you don't have it, install it from [nodejs.org](https://nodejs.org).

---

## 2. Get a Replicate API token (free to create)

Replicate gives you one API key that works for both image models (e.g. Flux)
and video models (e.g. Minimax Video). New accounts get a small amount of
free credit, then it's pay-as-you-go (image generations are typically
fractions of a cent; video generations are more, often $0.10–$1+ per clip
depending on the model and length).

1. Go to **https://replicate.com** and sign up (GitHub or email).
2. Go to **https://replicate.com/account/api-tokens**.
3. Click **Create token**, give it a name, and copy the value
   (it looks like `r8_...`).
4. Keep this tab open — you'll paste it in the next step.

---

## 3. Set up the project

```bash
# 1. Install dependencies
npm install

# 2. Create your local environment file
cp .env.example .env

# 3. Open .env and paste your token:
#    REPLICATE_API_TOKEN=r8_your_token_here

# 4. Start the server
npm start
```

You should see:

```
Lumeo AI Studio running at http://localhost:3000
```

Open that URL in your browser. You'll land on the marketing page — click
**Open the studio** to generate something.

If you forget to add a token, the studio still loads but shows a banner
telling you generation won't work until you add `REPLICATE_API_TOKEN`.

---

## 4. Using the studio

- **Image / Video tabs** — switch between the two generation modes.
- **Prompt** — describe what you want, in plain language. Be specific about
  subject, setting, lighting, and style for better results.
- **Aspect ratio** — square, widescreen, portrait, etc.
- **Clip length** (video only) — 5 or 10 seconds.
- **Reference image** (optional) — upload a photo to use as a starting point
  (image-to-image for the image engine, image-to-video for the video engine).
- **Generate** — sends the job to Replicate and polls until it's done. Video
  jobs can take anywhere from ~30 seconds to a few minutes.
- **History** — your last 24 generations are saved in your browser's local
  storage (not on any server) so you can revisit them.

---

## 5. Swapping the AI models

The models used are set in `.env`:

```
IMAGE_MODEL=black-forest-labs/flux-schnell
VIDEO_MODEL=minimax/video-01
```

To use a different model:

1. Browse **https://replicate.com/explore** and pick a model.
2. Open its **API** tab to see the exact input field names it expects
   (e.g. `prompt`, `aspect_ratio`, `image`, `duration` — these vary by model).
3. Update `IMAGE_MODEL` or `VIDEO_MODEL` in `.env` to `owner/model-name`.
4. If the new model expects different input fields than the defaults Lumeo
   sends, adjust the `input` object inside the `/api/generate` route in
   `server.js` to match.

---

## 6. Deploying it for real

This is a normal Node app, so it runs on most hosts:

- **Render / Railway / Fly.io** — connect your repo, set the
  `REPLICATE_API_TOKEN` (and optionally `IMAGE_MODEL` / `VIDEO_MODEL`)
  environment variables in the dashboard, set the start command to
  `npm start`.
- **A VPS** — `npm install && npm start`, ideally behind a process manager
  like `pm2` and a reverse proxy like nginx for HTTPS.

Never commit your `.env` file or hardcode your token in the frontend —
everything in `public/` is visible to anyone who opens the site.

---

## 7. Troubleshooting

| Problem | Likely cause |
|---|---|
| Banner: "No Replicate API token found" | `.env` is missing, not named exactly `.env`, or `REPLICATE_API_TOKEN` is still the placeholder value. Restart the server after editing `.env`. |
| `Generation failed — Replicate rejected the request` | The model's input fields don't match what's being sent. Check the model's API tab on Replicate and update `server.js`. |
| Generation is very slow / times out | Some video models genuinely take several minutes. The studio waits up to 6 minutes before giving up — try again, or pick a faster model. |
| 401/403 errors | Your API token is invalid, expired, or you're out of credit — check your Replicate account billing page. |

---

## 8. Customizing the look

All design tokens (colors, fonts, spacing) live at the top of
`public/css/style.css` as CSS variables — change `--accent`, `--coral`,
`--bg`, etc. to re-theme the whole site. The logo, name "Lumeo", and all
copy live directly in `index.html` / `studio.html`.
