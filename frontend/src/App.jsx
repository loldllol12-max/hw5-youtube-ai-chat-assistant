import React from "react";
import { Routes, Route, Link, useNavigate } from "react-router-dom";
import RequireAuth from "./auth/RequireAuth.jsx";
import Login from "./auth/Login.jsx";
import Register from "./auth/Register.jsx";
import Chat from "./pages/Chat.jsx";
import ChannelDownload from "./pages/ChannelDownload.jsx";
import { clearAuth, getToken, getUser } from "./api.js";

function TopNav() {
  const nav = useNavigate();
  const token = getToken();
  const user = getUser();

  return (
    <div className="topNav">
      <div className="brand"><span className="logo">▶</span> YouTube AI Chat Assistant</div>
      {token ? (
        <div className="navLinks">
          <Link to="/" className="navLink">Chat</Link>
          <Link to="/download" className="navLink">YouTube Channel Download</Link>
          <div className="muted small" style={{ marginRight: 10 }}>{user ? `${user.first_name} ${user.last_name}` : ""}</div>
          <button className="btn" onClick={() => { clearAuth(); nav("/login"); }}>Logout</button>
        </div>
      ) : (
        <div className="navLinks">
          <Link to="/login" className="navLink">Login</Link>
          <Link to="/register" className="navLink">Create Account</Link>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <div className="appShell">
      <TopNav />
      <div className="appMain">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<RequireAuth><Chat /></RequireAuth>} />
          <Route path="/download" element={<RequireAuth><ChannelDownload /></RequireAuth>} />
        </Routes>
      </div>
    </div>
  );
}
