import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setAuth } from "../api.js";

export default function Register() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [err, setErr] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setErr("");
    try {
      const out = await api.register({ email, password, first_name: firstName, last_name: lastName });
      setAuth(out.token, out.user);
      nav("/");
    } catch (e2) { setErr(String(e2.message || e2)); }
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <h1>Create Account</h1>
        <p className="muted">Add your name so the AI can address you personally.</p>
        {err && <div className="alert">{err}</div>}
        <form onSubmit={onSubmit} className="form">
          <label>First Name</label>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
          <label>Last Name</label>
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} required />
          <label>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
          <label>Password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
          <button className="btn primary" type="submit">Create</button>
        </form>
        <p className="muted">Already have an account? <Link to="/login">Login</Link></p>
      </div>
    </div>
  );
}
