import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { OpenAI } from "openai";
import { YoutubeTranscript } from "youtube-transcript";
import { initDb, getDb } from "./db.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

initDb();

const PORT = process.env.PORT || 5176;
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

function nowIso() { return new Date().toISOString(); }
function signToken(user) { return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" }); }

function authMiddleware(req, res, next) {
  const hdr = req.headers.authorization || "";
  const m = hdr.match(/^Bearer (.+)$/);
  if (!m) return res.status(401).json({ error: "Missing token" });
  try {
    const payload = jwt.verify(m[1], JWT_SECRET);
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.post("/api/auth/register", async (req, res) => {
  const { email, password, first_name, last_name } = req.body || {};
  if (!email || !password || !first_name || !last_name) {
    return res.status(400).json({ error: "email, password, first_name, last_name required" });
  }
  const hash = await bcrypt.hash(password, 10);
  const db = getDb();
  db.run(
    "INSERT INTO users (email, password_hash, first_name, last_name, created_at) VALUES (?, ?, ?, ?, ?)",
    [email.toLowerCase(), hash, first_name.trim(), last_name.trim(), nowIso()],
    function (err) {
      if (err) { db.close(); return res.status(400).json({ error: "Email already exists" }); }
      const user = { id: this.lastID, email: email.toLowerCase(), first_name, last_name };
      const token = signToken(user);
      db.close();
      return res.json({ token, user });
    }
  );
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password required" });
  const db = getDb();
  db.get("SELECT * FROM users WHERE email = ?", [email.toLowerCase()], async (err, row) => {
    if (err || !row) { db.close(); return res.status(401).json({ error: "Invalid credentials" }); }
    const ok = await bcrypt.compare(password, row.password_hash);
    if (!ok) { db.close(); return res.status(401).json({ error: "Invalid credentials" }); }
    const user = { id: row.id, email: row.email, first_name: row.first_name, last_name: row.last_name };
    const token = signToken(user);
    db.close();
    return res.json({ token, user });
  });
});

app.get("/api/user/me", authMiddleware, (req, res) => {
  const db = getDb();
  db.get("SELECT id, email, first_name, last_name, created_at FROM users WHERE id = ?", [req.userId], (err, row) => {
    db.close();
    if (err || !row) return res.status(404).json({ error: "Not found" });
    return res.json({ user: row });
  });
});

// Upload channel JSON
const upload = multer({ dest: path.join(process.cwd(), "data", "uploads") });

app.post("/api/channel/upload", authMiddleware, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "file required" });
  const userDir = path.join(process.cwd(), "data", "user", String(req.userId));
  fs.mkdirSync(userDir, { recursive: true });
  const dest = path.join(userDir, "channel.json");
  fs.renameSync(req.file.path, dest);

  const db = getDb();
  db.run(
    "INSERT INTO user_files (user_id, kind, path, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, kind) DO UPDATE SET path=excluded.path, updated_at=excluded.updated_at",
    [req.userId, "channel_json", dest, nowIso()],
    (err) => {
      db.close();
      if (err) return res.status(500).json({ error: "db error" });
      return res.json({ ok: true });
    }
  );
});

function readUserChannelJson(userId) {
  const p = path.join(process.cwd(), "data", "user", String(userId), "channel.json");
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, "utf-8")); } catch { return null; }
}

// yt-dlp based channel download
const jobs = new Map();

function runCmd(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { ...opts });
    let stdout = "";
    let stderr = "";
    p.stdout.on("data", (d) => (stdout += d.toString()));
    p.stderr.on("data", (d) => (stderr += d.toString()));
    p.on("close", (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(stderr || `Command failed: ${cmd} ${args.join(" ")}`));
    });
  });
}

async function fetchChannelVideoUrls(channelUrl, maxVideos) {
  const { stdout } = await runCmd("yt-dlp", ["-J", "--flat-playlist", "--playlist-end", String(maxVideos), channelUrl]);
  const j = JSON.parse(stdout);
  const entries = Array.isArray(j.entries) ? j.entries : [];
  return entries.map((e) => `https://www.youtube.com/watch?v=${e.url || e.id}`).slice(0, maxVideos);
}

async function fetchVideoInfo(videoUrl) {
  const { stdout } = await runCmd("yt-dlp", ["-J", "--no-warnings", "--quiet", videoUrl]);
  return JSON.parse(stdout);
}

function pickBestThumbnail(thumbnails) {
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return "";
  const sorted = [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0));
  return sorted[0].url || "";
}

function parseVideoId(url) {
  const m = url.match(/[?&]v=([^&]+)/);
  return m ? m[1] : "";
}

async function tryTranscript(videoId) {
  try {
    const parts = await YoutubeTranscript.fetchTranscript(videoId);
    return parts.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
  } catch { return ""; }
}

app.post("/api/youtube/start_download", authMiddleware, async (req, res) => {
  const { channel_url, max_videos } = req.body || {};
  const maxVideos = Math.max(1, Math.min(100, Number(max_videos || 10)));
  if (!channel_url) return res.status(400).json({ error: "channel_url required" });

  const jobId = String(Date.now()) + "_" + Math.random().toString(16).slice(2);
  jobs.set(jobId, { progress: 0, status: "starting", filePath: "", error: "" });

  (async () => {
    try {
      jobs.set(jobId, { progress: 5, status: "fetching list", filePath: "", error: "" });
      const urls = await fetchChannelVideoUrls(channel_url, maxVideos);
      const out = { channel_url, downloaded_at: nowIso(), max_videos: maxVideos, videos: [] };

      for (let i = 0; i < urls.length; i++) {
        jobs.set(jobId, { progress: 5 + Math.round((i / urls.length) * 90), status: `video ${i+1}/${urls.length}`, filePath: "", error: "" });
        const info = await fetchVideoInfo(urls[i]);
        const id = info.id || parseVideoId(urls[i]);
        const transcript = id ? await tryTranscript(id) : "";
        out.videos.push({
          title: info.title || "",
          description: info.description || "",
          transcript: transcript || "",
          duration_sec: Number(info.duration || 0),
          release_date: String(info.release_date || info.upload_date || ""),
          view_count: Number(info.view_count || 0),
          like_count: Number(info.like_count || 0),
          comment_count: Number(info.comment_count || 0),
          video_url: info.webpage_url || urls[i],
          thumbnail_url: pickBestThumbnail(info.thumbnails)
        });
      }

      const userDir = path.join(process.cwd(), "data", "user", String(req.userId));
      fs.mkdirSync(userDir, { recursive: true });
      const filePath = path.join(userDir, "channel_download.json");
      fs.writeFileSync(filePath, JSON.stringify(out, null, 2), "utf-8");

      jobs.set(jobId, { progress: 100, status: "done", filePath, error: "" });
    } catch (e) {
      jobs.set(jobId, { progress: 100, status: "error", filePath: "", error: String(e.message || e) });
    }
  })();

  return res.json({ jobId });
});

app.get("/api/youtube/progress/:jobId", authMiddleware, (req, res) => {
  const j = jobs.get(req.params.jobId);
  if (!j) return res.status(404).json({ error: "job not found" });
  return res.json(j);
});

app.get("/api/youtube/download/:jobId", authMiddleware, (req, res) => {
  const j = jobs.get(req.params.jobId);
  if (!j || j.status !== "done" || !j.filePath) return res.status(404).json({ error: "not ready" });
  return res.download(j.filePath, "channel_data.json");
});

// Tool functions
function stats(channelJson, field) {
  const vids = channelJson?.videos || channelJson || [];
  const arr = vids.map(v => Number(v?.[field])).filter(x => Number.isFinite(x));
  if (!arr.length) return { field, error: "No numeric values found for this field." };
  arr.sort((a,b)=>a-b);
  const n = arr.length;
  const mean = arr.reduce((s,x)=>s+x,0)/n;
  const median = n%2 ? arr[(n-1)/2] : (arr[n/2-1]+arr[n/2])/2;
  const variance = arr.reduce((s,x)=>s+(x-mean)**2,0)/n;
  const std = Math.sqrt(variance);
  return { field, n, mean, median, std, min: arr[0], max: arr[n-1] };
}
function plot(channelJson, metric) {
  const vids = channelJson?.videos || channelJson || [];
  const points = vids.map(v => ({
    release_date: v.release_date || "",
    value: Number(v?.[metric]),
    title: v.title || "",
    video_url: v.video_url || "",
    thumbnail_url: v.thumbnail_url || ""
  })).filter(p => p.release_date && Number.isFinite(p.value))
    .sort((a,b)=>String(a.release_date).localeCompare(String(b.release_date)));
  return { metric, points };
}
function pickVideo(channelJson, query) {
  const vids = channelJson?.videos || channelJson || [];
  if (!vids.length) return { error: "No videos loaded." };
  const q = String(query||"").trim().toLowerCase();
  let v = null;
  if (q === "most viewed" || q === "most-viewed") {
    v = [...vids].sort((a,b)=>Number(b.view_count||0)-Number(a.view_count||0))[0];
  } else if (q === "first" || q === "1") v = vids[0];
  else if (q === "last") v = vids[vids.length-1];
  else if (/^\d+$/.test(q)) v = vids[Math.min(Math.max(1,parseInt(q,10))-1, vids.length-1)];
  else v = vids.find(x => String(x.title||"").toLowerCase().includes(q)) || null;

  if (!v) return { error: "Could not find a matching video. Try a different title keyword or 'most viewed'." };
  return { title: v.title||"", thumbnail_url: v.thumbnail_url||"", video_url: v.video_url||"", release_date: v.release_date||"", view_count: Number(v.view_count||0) };
}

const lastAnchor = new Map();

app.post("/api/chat/anchor_image", authMiddleware, (req, res) => {
  const { data_url } = req.body || {};
  if (!data_url || typeof data_url !== "string" || !data_url.startsWith("data:image/")) {
    return res.status(400).json({ error: "data_url must be a data:image/* URL" });
  }
  lastAnchor.set(String(req.userId), data_url);
  return res.json({ ok: true });
});

function loadPromptChat() {
  const p = path.join(process.cwd(), "..", "frontend", "public", "prompt_chat.txt");
  try { return fs.readFileSync(p, "utf-8"); } catch { return "You are a YouTube AI Chat Assistant."; }
}

function systemPrompt(user, channelLoaded) {
  return loadPromptChat() + `\n\nUSER:\n- first_name: ${user.first_name}\n- last_name: ${user.last_name}\n\n` +
    (channelLoaded ? "Channel JSON is loaded and available to tools.\n" : "No channel JSON is loaded yet.\n") +
    "In your first assistant message, greet the user by their first name.";
}

const toolSchemas = [
  { type: "function", function: { name: "generateImage", description: "Generate an image from a text prompt and latest anchor image if available.", parameters: { type: "object", properties: { prompt: { type: "string" }, anchor: { type: "string", enum: ["latest","none"] }, size: { type: "string" } }, required: ["prompt"] } } },
  { type: "function", function: { name: "plot_metric_vs_time", description: "Plot numeric metric vs time for channel videos.", parameters: { type: "object", properties: { metric: { type: "string" } }, required: ["metric"] } } },
  { type: "function", function: { name: "play_video", description: "Select a video by title keyword, ordinal, or most viewed.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "compute_stats_json", description: "Compute stats for a numeric field in channel JSON.", parameters: { type: "object", properties: { field: { type: "string" } }, required: ["field"] } } }
];

async function generateImageTool(args, userId) {
  if (!OPENAI_API_KEY) return { error: "Server is missing OPENAI_API_KEY. Set it in backend/.env." };
  const anchor = (args.anchor || "latest") === "latest" ? lastAnchor.get(String(userId)) : null;
  try {
    if (anchor) {
      const m = anchor.match(/^data:(image\/\w+);base64,(.+)$/);
      if (!m) throw new Error("Invalid anchor image format.");
      const mime = m[1];
      const buf = Buffer.from(m[2], "base64");
      const resp = await openai.images.edit({
        model: "gpt-image-1",
        image: [{ data: buf, mime_type: mime }],
        prompt: args.prompt,
        size: args.size || "1024x1024",
      });
      const b64 = resp.data?.[0]?.b64_json;
      if (!b64) throw new Error("No image returned.");
      return { image_data_url: `data:image/png;base64,${b64}` };
    }
    const resp = await openai.images.generate({ model: "gpt-image-1", prompt: args.prompt, size: args.size || "1024x1024" });
    const b64 = resp.data?.[0]?.b64_json;
    if (!b64) throw new Error("No image returned.");
    return { image_data_url: `data:image/png;base64,${b64}` };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

async function runChat({ user, messages, channelJson }) {
  if (!OPENAI_API_KEY) return { error: "Server is missing OPENAI_API_KEY. Set it in backend/.env to enable chat." };

  const input = [{ role: "system", content: systemPrompt(user, Boolean(channelJson)) }, ...messages];
  let response = await openai.responses.create({ model: "gpt-5-nano", input, tools: toolSchemas });

  const events = [];
  const maxIters = 5;
  for (let iter = 0; iter < maxIters; iter++) {
    const text = (response.output_text || "").trim();
    if (text) events.push({ type: "assistant_text", text });

    const toolCalls = (response.output || []).filter(o => o.type === "function_call");
    if (!toolCalls.length) break;

    const toolOutputs = [];
    for (const tc of toolCalls) {
      const name = tc.name;
      let args = {};
      try { args = JSON.parse(tc.arguments || "{}"); } catch {}
      let result = { error: "Unknown tool." };

      if (name === "compute_stats_json") {
        result = channelJson ? stats(channelJson, args.field) : { error: "No channel JSON loaded." };
      } else if (name === "plot_metric_vs_time") {
        result = channelJson ? plot(channelJson, args.metric) : { error: "No channel JSON loaded." };
      } else if (name === "play_video") {
        result = channelJson ? pickVideo(channelJson, args.query) : { error: "No channel JSON loaded." };
      } else if (name === "generateImage") {
        result = await generateImageTool(args, user.id);
      }

      events.push({ type: "tool_result", tool: name, data: result });
      toolOutputs.push({ type: "function_call_output", call_id: tc.call_id, output: JSON.stringify(result) });
    }

    response = await openai.responses.create({ model: "gpt-5-nano", input: [...input, ...toolOutputs], tools: toolSchemas });
  }
  return { events };
}

app.post("/api/chat", authMiddleware, async (req, res) => {
  const { messages } = req.body || {};
  if (!Array.isArray(messages)) return res.status(400).json({ error: "messages[] required" });

  const db = getDb();
  db.get("SELECT id, email, first_name, last_name FROM users WHERE id = ?", [req.userId], async (err, user) => {
    db.close();
    if (err || !user) return res.status(404).json({ error: "User not found" });
    const channelJson = readUserChannelJson(req.userId);
    try {
      const out = await runChat({ user, messages, channelJson });
      return res.json(out);
    } catch (e) {
      return res.status(500).json({ error: String(e.message || e) });
    }
  });
});

app.listen(PORT, () => console.log(`Backend listening on http://localhost:${PORT}`));
