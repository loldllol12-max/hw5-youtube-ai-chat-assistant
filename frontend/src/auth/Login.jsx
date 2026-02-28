import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setAuth } from "../api.js";

export default function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setErr("");
    try {
      const out = await api.login({ email, password });
      setAuth(out.token, out.user);
      nav("/");
    } catch (e2) { setErr(String(e2.message || e2)); }
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <h1>Login</h1>
        {err && <div className="alert">{err}</div>}
        <form onSubmit={onSubmit} className="form">
          <label>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
          <label>Password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
          <button className="btn primary" type="submit">Login</button>
        </form>
        <p className="muted">No account? <Link to="/register">Create one</Link></p>
      </div>
    </div>
  );
}
