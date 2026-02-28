# HW5 - YouTube AI Chat Assistant (Starter + Solutions)

Implements all Homework 5 requirements:
- Auth includes **First Name** and **Last Name** saved to SQLite.
- "YouTube Channel Download" tab downloads channel video metadata to JSON with a progress bar.
- Drag-and-drop / upload JSON into Chat so tools can analyze it (saved server-side per user).
- Required tools implemented:
  - generateImage
  - plot_metric_vs_time
  - play_video
  - compute_stats_json
- Tool purposes and the YouTube-assistant system prompt are documented in `frontend/public/prompt_chat.txt`.

## Prerequisites
- Node 18+
- `yt-dlp` installed locally (required for channel download):
  - macOS: `brew install yt-dlp`
  - pip: `pip install yt-dlp`

## Run
### Backend
```bash
cd backend
cp .env.example .env
# add OPENAI_API_KEY to backend/.env
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5175

## Grader notes
- A sample file is included at `frontend/public/veritasium_10_videos.json` for quick testing.
- For **generateImage**, upload an anchor image in chat, then ask for an image (e.g. "generate a thumbnail in Veritasium style").
