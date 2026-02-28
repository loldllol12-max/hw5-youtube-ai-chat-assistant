import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, getUser } from "../api.js";
import ChartMessage from "../components/ChartMessage.jsx";
import VideoCard from "../components/VideoCard.jsx";
import ImageMessage from "../components/ImageMessage.jsx";
import StatsMessage from "../components/StatsMessage.jsx";

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = reject;
    r.readAsText(file);
  });
}
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

export default function Chat() {
  const user = useMemo(() => getUser(), []);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [channelLoaded, setChannelLoaded] = useState(false);
  const [anchorImage, setAnchorImage] = useState("");

  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    if (!user) return;
    if (messages.length) return;
    (async () => {
      try {
        setBusy(true);
        const seed = [{ role: "user", content: `Start the chat and greet me by name. My name is ${user.first_name} ${user.last_name}.` }];
        const out = await api.chat({ messages: seed });
        const newMsgs = [];
        for (const ev of out.events || []) {
          if (ev.type === "assistant_text") newMsgs.push({ role: "assistant", content: ev.text });
          if (ev.type === "tool_result") newMsgs.push({ role: "tool", tool: ev.tool, data: ev.data });
        }
        setMessages(newMsgs);
      } catch (e) { setError(String(e.message || e)); }
      finally { setBusy(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function send() {
    if (!input.trim()) return;
    setError("");
    const next = [...messages, { role: "user", content: input.trim() }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const chatMsgs = next.filter((m) => m.role === "user" || m.role === "assistant")
                           .map((m) => ({ role: m.role, content: m.content }));
      const out = await api.chat({ messages: chatMsgs });
      const appended = [];
      for (const ev of out.events || []) {
        if (ev.type === "assistant_text") appended.push({ role: "assistant", content: ev.text });
        if (ev.type === "tool_result") appended.push({ role: "tool", tool: ev.tool, data: ev.data });
      }
      setMessages((prev) => [...prev, ...appended]);
    } catch (e) { setError(String(e.message || e)); }
    finally { setBusy(false); }
  }

  async function onDropJson(file) {
    setError("");
    try {
      await api.uploadChannelJson(file);
      setChannelLoaded(true);
      const txt = await readFileAsText(file);
      const parsed = JSON.parse(txt);
      const n = Array.isArray(parsed?.videos) ? parsed.videos.length : (Array.isArray(parsed) ? parsed.length : 0);
      setMessages((prev) => [...prev, { role: "system", content: `Loaded channel JSON with ${n} videos. Ask for plots, stats, or play a video.` }]);
    } catch (e) { setError(`JSON upload failed: ${String(e.message || e)}`); }
  }

  async function onDropImage(file) {
    setError("");
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setAnchorImage(dataUrl);
      await api.setAnchorImage(dataUrl);
      setMessages((prev) => [...prev, { role: "system", content: "Anchor image uploaded. Ask: 'generate an image based on this'." }]);
    } catch (e) { setError(`Image upload failed: ${String(e.message || e)}`); }
  }

  function onFileInput(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type === "application/json" || f.name.toLowerCase().endsWith(".json")) return onDropJson(f);
    if (f.type.startsWith("image/")) return onDropImage(f);
    setError("Unsupported file type. Upload a JSON or an image.");
  }

  function renderMessage(m, idx) {
    if (m.role === "assistant") return <div key={idx} className="msg assistant"><div className="bubble">{m.content}</div></div>;
    if (m.role === "user") return <div key={idx} className="msg user"><div className="bubble">{m.content}</div></div>;
    if (m.role === "system") return <div key={idx} className="msg system"><div className="bubble">{m.content}</div></div>;
    if (m.role === "tool") {
      if (m.tool === "plot_metric_vs_time") return <div key={idx} className="msg tool"><ChartMessage payload={m.data} /></div>;
      if (m.tool === "play_video") return <div key={idx} className="msg tool"><VideoCard video={m.data} /></div>;
      if (m.tool === "generateImage") return <div key={idx} className="msg tool">{m.data?.image_data_url ? <ImageMessage dataUrl={m.data.image_data_url} /> : <div className="chatCard"><b>Error:</b> {m.data?.error || "Image failed"}</div>}</div>;
      if (m.tool === "compute_stats_json") return <div key={idx} className="msg tool"><StatsMessage stats={m.data} /></div>;
      return <div key={idx} className="msg tool"><div className="chatCard"><b>{m.tool}</b><pre className="pre">{JSON.stringify(m.data, null, 2)}</pre></div></div>;
    }
    return null;
  }

  return (
    <div className="chatPage">
      <div className="chatHeader">
        <div>
          <h2>Chat</h2>
          <div className="muted small">
            {user ? `Logged in as ${user.first_name} ${user.last_name}` : ""}
            {channelLoaded ? " · Channel JSON loaded" : " · No channel JSON loaded"}
            {anchorImage ? " · Anchor image ready" : ""}
          </div>
        </div>
        <div className="fileRow">
          <label className="btn">
            Upload JSON or Image
            <input type="file" onChange={onFileInput} style={{ display: "none" }} />
          </label>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      <div className="chatBody">
        {messages.map(renderMessage)}
        <div ref={endRef} />
      </div>

      <div className="chatComposer">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={channelLoaded ? "Ask: plot view_count vs time, compute stats for like_count, play most viewed..." : "Tip: Upload channel JSON or use the YouTube Channel Download tab first."}
          rows={2}
        />
        <button className="btn primary" onClick={send} disabled={busy}>{busy ? "Thinking..." : "Send"}</button>
      </div>

      <div className="muted small" style={{ marginTop: 8 }}>
        Try: “plot view_count vs time”, “compute stats for like_count”, or “play most viewed”.
      </div>
    </div>
  );
}
