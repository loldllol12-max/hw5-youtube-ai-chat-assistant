import React, { useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import Lightbox from "./Lightbox.jsx";

function downloadJson(data, filename = "chart_data.json") {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ChartMessage({ payload }) {
  const [open, setOpen] = useState(false);
  const data = useMemo(() => {
    const pts = payload?.points || [];
    return pts.map((p) => ({ date: p.release_date, value: p.value, title: p.title }));
  }, [payload]);

  const chart = (
    <div className="chartWrap">
      <div className="chartHeader">
        <div><b>{payload?.metric}</b> vs time</div>
        <button className="btn" onClick={(e) => { e.stopPropagation(); downloadJson(payload, "plot_metric_vs_time.json"); }}>Download</button>
      </div>
      <div className="chartArea">
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data}>
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line type="monotone" dataKey="value" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="muted small">Click chart to enlarge.</div>
    </div>
  );

  return (
    <>
      <div className="chatCard clickable" onClick={() => setOpen(true)}>
        {chart}
      </div>
      <Lightbox open={open} onClose={() => setOpen(false)}>
        <div style={{ width: "80vw", maxWidth: 900 }}>
          {chart}
        </div>
      </Lightbox>
    </>
  );
}
