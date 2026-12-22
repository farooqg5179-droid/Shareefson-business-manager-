import React, { useState } from "react";
import { useAuth } from "./AuthContext";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const isSignup = mode === "signup";

  const submit = async (event) => {
    event.preventDefault();
    setError(""); setMessage("");
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) { setError("Email and password are required."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setBusy(true);
    try {
      const result = isSignup ? await signUp(cleanEmail, password) : await signIn(cleanEmail, password);
      if (result.error) { setError(result.error.message); return; }
      if (isSignup && !result.data?.session) setMessage("Account created. Check your email to confirm the account, then sign in.");
      else window.history.replaceState({}, "", "/");
    } catch (err) {
      setError(err?.message || "Authentication failed.");
    } finally { setBusy(false); }
  };

  return (
    <main className="bizora-auth-page">
      <section className="bizora-auth-card">
        <img className="bizora-auth-icon" src="/bizora-icon.svg" alt="Bizora app icon" />
        <p className="bizora-auth-kicker">SMART BUSINESS MANAGEMENT</p>
        <h1>Bizora</h1>
        <p className="bizora-auth-subtitle">One workspace for your business</p>
        <div className="bizora-auth-tabs" role="tablist" aria-label="Account access">
          <button type="button" role="tab" aria-selected={!isSignup} className={!isSignup ? "active" : ""} onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Sign in</button>
          <button type="button" role="tab" aria-selected={isSignup} className={isSignup ? "active" : ""} onClick={() => { setMode("signup"); setError(""); setMessage(""); }}>Create account</button>
        </div>
        <form onSubmit={submit} className="bizora-auth-form">
          <label htmlFor="bizora-email">Email</label>
          <input id="bizora-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="bizora-password">Password</label>
          <input id="bizora-password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete={isSignup ? "new-password" : "current-password"} minLength={6} required />
          {error && <div className="bizora-auth-error" role="alert">{error}</div>}
          {message && <div className="bizora-auth-message" role="status">{message}</div>}
          <button className="bizora-auth-submit" type="submit" disabled={busy}>{busy ? "Please wait..." : isSignup ? "Create account" : "Sign in"}</button>
        </form>
        <p className="bizora-auth-footer">Your business data is protected with secure sign-in and account-level access controls.</p>
      </section>
    </main>
  );
}
