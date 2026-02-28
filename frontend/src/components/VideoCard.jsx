import React from "react";

export default function VideoCard({ video }) {
  if (video?.error) return <div className="chatCard"><b>Error:</b> {video.error}</div>;
  return (
    <a className="videoCard" href={video.video_url} target="_blank" rel="noreferrer">
      <img src={video.thumbnail_url} alt={video.title} />
      <div className="videoCardBody">
        <div className="videoTitle">{video.title}</div>
        <div className="muted small">
          {video.release_date ? `Released: ${video.release_date}` : ""}
          {typeof video.view_count === "number" ? ` · Views: ${video.view_count.toLocaleString()}` : ""}
        </div>
        <div className="muted small">Click to open on YouTube</div>
      </div>
    </a>
  );
}
