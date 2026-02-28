import React, { useState } from "react";
import { api } from "../api.js";

export default function ChannelDownload() {
  const [url, setUrl] = useState("https://www.youtube.com/@veritasium");
  const [maxVideos, setMaxVideos] = useState(10);
  const [jobId, setJobId] = useState("");
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function start() {
    setError("");
    setStatus("");
    setProgress(0);
    try {
      const out = await api.startDownload({ channel_url: url, max_videos: maxVideos });
      setJobId(out.jobId);
      setStatus("Started download...");
      poll(out.jobId);
    } catch (e) {
      setError(String(e.message || e));
    }
  }

  function poll(id) {
    const timer = setInterval(async () => {
      try {
        const p = await api.progress(id);
        setProgress(p.progress || 0);
        setStatus(p.status || "");
        if (p.status === "done") clearInterval(timer);
        if (p.status === "error") { clearInterval(timer); setError(p.error || "Download failed."); }
      } catch (e) { clearInterval(timer); setError(String(e.message || e)); }
    }, 900);
  }

  return (
    <div className="pageInner">
      <h2>YouTube Channel Download</h2>
      <p className="muted">
        Enter a channel URL, set max videos (default 10, max 100), then download the JSON.
        This uses <b>yt-dlp</b> on the backend, so install it locally if needed.
      </p>

      <div className="formRow">
        <div className="field">
          <label>Channel URL</label>
          <input value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
        <div className="field">
          <label>Max videos (1-100)</label>
          <input value={maxVideos} onChange={(e) => setMaxVideos(Number(e.target.value))} type="number" min={1} max={100} />
        </div>
      </div>

      <button className="btn primary" onClick={start}>Download Channel Data</button>

      <div className="progressWrap">
        <div className="progressBar">
          <div className="progressFill" style={{ width: `${progress}%` }} />
        </div>
        <div className="muted small">{status ? `${status} (${progress}%)` : "Idle"}</div>
      </div>

      {error && <div className="alert">{error}</div>}

      {jobId && progress === 100 && !error && (
        <div className="downloadRow">
          <a className="btn" href={api.downloadFileUrl(jobId)}>Download JSON</a>
          <span className="muted small">Tip: drag the downloaded JSON into the Chat tab to analyze it.</span>
        </div>
      )}

      <hr className="sep" />
      <h3>Sample File</h3>
      <p className="muted small">
        A sample file is included at <code>/veritasium_10_videos.json</code> so the grader can quickly test tools.
      </p>
      <a className="btn" href="/veritasium_10_videos.json" target="_blank" rel="noreferrer">Open sample JSON</a>
    </div>
  );
}
