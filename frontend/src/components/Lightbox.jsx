import React from "react";

export default function Lightbox({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="lightbox" onClick={onClose}>
      <div className="lightboxInner" onClick={(e) => e.stopPropagation()}>
        <button className="lightboxClose" onClick={onClose} title="Close">✕</button>
        {children}
      </div>
    </div>
  );
}
