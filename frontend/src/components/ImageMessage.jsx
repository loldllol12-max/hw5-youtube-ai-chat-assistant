import React, { useState } from "react";
import Lightbox from "./Lightbox.jsx";

function downloadDataUrl(dataUrl, filename="image.png") {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

export default function ImageMessage({ dataUrl }) {
  const [open, setOpen] = useState(false);
  if (!dataUrl) return null;

  return (
    <>
      <div className="chatCard">
        <img className="chatImage clickable" src={dataUrl} alt="generated" onClick={() => setOpen(true)} />
        <div className="row">
          <button className="btn" onClick={() => downloadDataUrl(dataUrl, "generated.png")}>Download</button>
          <span className="muted small">Click image to enlarge.</span>
        </div>
      </div>
      <Lightbox open={open} onClose={() => setOpen(false)}>
        <img className="chatImageLarge" src={dataUrl} alt="generated-large" />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" onClick={() => downloadDataUrl(dataUrl, "generated.png")}>Download</button>
        </div>
      </Lightbox>
    </>
  );
}
