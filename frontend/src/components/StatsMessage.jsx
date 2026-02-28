import React from "react";

export default function StatsMessage({ stats }) {
  if (!stats) return null;
  if (stats.error) return <div className="chatCard"><b>Error:</b> {stats.error}</div>;
  return (
    <div className="chatCard">
      <div><b>Stats for:</b> {stats.field}</div>
      <table className="table">
        <tbody>
          <tr><td>n</td><td>{stats.n}</td></tr>
          <tr><td>mean</td><td>{Number(stats.mean).toFixed(2)}</td></tr>
          <tr><td>median</td><td>{Number(stats.median).toFixed(2)}</td></tr>
          <tr><td>std</td><td>{Number(stats.std).toFixed(2)}</td></tr>
          <tr><td>min</td><td>{stats.min}</td></tr>
          <tr><td>max</td><td>{stats.max}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
