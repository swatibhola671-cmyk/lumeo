// --------------------------------------------------------------
// Lumeo AI Studio — backend server
// --------------------------------------------------------------
// This small Express server does two jobs:
//   1. Serves the static frontend (the /public folder).
//   2. Acts as a secure middle-man between the browser and the
//      Replicate API, so your API token never reaches the client.
//
// Endpoints:
//   POST /api/generate        -> starts an image or video generation
//   GET  /api/status/:id      -> checks progress / fetches the result
//   GET  /api/config          -> tells the frontend if a token is set
// --------------------------------------------------------------

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use(express.json({ limit: "20mb" })); // 20mb so reference images can be uploaded
app.use(express.static(path.join(__dirname, "public")));

const REPLICATE_API = "https://api.replicate.com/v1";
const REPLICATE_API_TOKEN = process.env.REPLICATE_API_TOKEN;
const IMAGE_MODEL = process.env.IMAGE_MODEL || "black-forest-labs/flux-schnell";
const VIDEO_MODEL = process.env.VIDEO_MODEL || "minimax/video-01";
const PORT = process.env.PORT || 3000;

// ----------------------------------------------------------------
// Helper: bail out early with a clear message if no token is set
// ----------------------------------------------------------------
function ensureToken(res) {
  if (!REPLICATE_API_TOKEN || REPLICATE_API_TOKEN === "your_replicate_api_token_here") {
    res.status(500).json({
      error:
        "No Replicate API token found on the server. Add REPLICATE_API_TOKEN to your .env file and restart the server.",
    });
    return false;
  }
  return true;
}

// ----------------------------------------------------------------
// GET /api/config — lets the frontend know whether generation is ready
// ----------------------------------------------------------------
app.get("/api/config", (req, res) => {
  res.json({
    ready: Boolean(
      REPLICATE_API_TOKEN && REPLICATE_API_TOKEN !== "your_replicate_api_token_here"
    ),
    imageModel: IMAGE_MODEL,
    videoModel: VIDEO_MODEL,
  });
});

// ----------------------------------------------------------------
// POST /api/generate — kicks off an image or video generation job
// Body: { type: "image" | "video", prompt: string, options: {...} }
// ----------------------------------------------------------------
app.post("/api/generate", async (req, res) => {
  if (!ensureToken(res)) return;

  const { type, prompt, options = {} } = req.body || {};

  if (!prompt || !prompt.trim()) {
    return res.status(400).json({ error: "A prompt is required." });
  }

  const isVideo = type === "video";
  const model = isVideo ? VIDEO_MODEL : IMAGE_MODEL;

  // Build the "input" object Replicate expects. Field names below
  // match the most common community models — if you swap to a
  // different model, check its "API" tab on replicate.com and
  // adjust these fields to match.
  const input = { prompt: prompt.trim() };

  if (!isVideo) {
    input.aspect_ratio = options.aspectRatio || "1:1";
    input.output_format = "png";
    input.num_outputs = 1;
  } else {
    if (options.aspectRatio) input.aspect_ratio = options.aspectRatio;
    if (options.duration) input.duration = options.duration;
  }

  // Optional reference image (image-to-image / image-to-video),
  // sent from the browser as a base64 data URL.
  if (options.image) {
    input.image = options.image;
  }

  try {
    const createRes = await fetch(`${REPLICATE_API}/models/${model}/predictions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REPLICATE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ input }),
    });

    const data = await createRes.json();

    if (!createRes.ok) {
      return res.status(createRes.status).json({
        error: data?.detail || data?.title || "Replicate rejected the request.",
      });
    }

    res.json({ id: data.id, status: data.status });
  } catch (err) {
    console.error("Generate error:", err);
    res.status(502).json({ error: "Could not reach the Replicate API." });
  }
});

// ----------------------------------------------------------------
// GET /api/status/:id — polls a prediction until it's done
// ----------------------------------------------------------------
app.get("/api/status/:id", async (req, res) => {
  if (!ensureToken(res)) return;

  const { id } = req.params;

  try {
    const r = await fetch(`${REPLICATE_API}/predictions/${id}`, {
      headers: { Authorization: `Bearer ${REPLICATE_API_TOKEN}` },
    });

    const data = await r.json();

    if (!r.ok) {
      return res.status(r.status).json({
        error: data?.detail || "Could not fetch generation status.",
      });
    }

    res.json({
      status: data.status, // starting | processing | succeeded | failed | canceled
      output: data.output,
      error: data.error,
      logs: data.logs,
    });
  } catch (err) {
    console.error("Status error:", err);
    res.status(502).json({ error: "Could not reach the Replicate API." });
  }
});

// ----------------------------------------------------------------
// Fallback — send index.html for any unmatched route (simple SPA-ish routing)
// ----------------------------------------------------------------
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`\n  Lumeo AI Studio running at http://localhost:${PORT}\n`);
  if (!REPLICATE_API_TOKEN || REPLICATE_API_TOKEN === "your_replicate_api_token_here") {
    console.log("  ⚠  No REPLICATE_API_TOKEN set yet — generation will not work until you add one to .env\n");
  }
});
