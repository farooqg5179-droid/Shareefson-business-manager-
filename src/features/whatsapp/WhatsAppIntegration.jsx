import React, { useEffect, useRef, useState } from "react";

const META_APP_ID = "1381022357216151";
const WHATSAPP_CONFIG_ID = "1526035649413444";
const GRAPH_API_VERSION = "v23.0";

export default function WhatsAppIntegration({ session }) {
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [sessionInfo, setSessionInfo] = useState(null);
  const [signupMode, setSignupMode] = useState("coexistence");
  const lastCodeRef = useRef("");

  useEffect(() => {
    let active = true;
    const onMessage = (event) => {
      if (event.origin !== "https://www.facebook.com" && event.origin !== "https://web.facebook.com") return;
      let payload = event.data;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload); } catch { return; }
      }
      if (!payload || payload.type !== "WA_EMBEDDED_SIGNUP") return;
      setSessionInfo(payload);
      if (payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" || payload.event === "FINISH") {
        setStatus("Meta onboarding complete. Secure server-side token exchange is the next required step.");
      } else if (payload.event === "CANCEL") {
        setStatus("WhatsApp setup was cancelled. No account was connected.");
      } else if (payload.event === "ERROR") {
        setStatus("Meta reported an onboarding error. Please check the Meta setup and try again.");
      }
    };
    window.addEventListener("message", onMessage);

    if (window.FB) {
      window.FB.init({ appId: META_APP_ID, autoLogAppEvents: true, xfbml: false, version: GRAPH_API_VERSION });
      setSdkReady(true);
    } else {
      window.fbAsyncInit = function () {
        window.FB.init({ appId: META_APP_ID, autoLogAppEvents: true, xfbml: false, version: GRAPH_API_VERSION });
        if (active) setSdkReady(true);
      };
      const existing = document.getElementById("facebook-jssdk");
      if (!existing) {
        const script = document.createElement("script");
        script.id = "facebook-jssdk";
        script.async = true;
        script.defer = true;
        script.crossOrigin = "anonymous";
        script.src = "https://connect.facebook.net/en_US/sdk.js";
        script.onerror = () => active && setStatus("Meta login SDK load nahi ho saka. Internet connection check karke refresh karein.");
        document.body.appendChild(script);
      }
    }
    return () => {
      active = false;
      window.removeEventListener("message", onMessage);
    };
  }, []);

  function launchSignup() {
    if (!session?.user?.id) {
      setStatus("Pehle Business Manager mein login karein.");
      return;
    }
    if (!window.FB || !sdkReady) {
      setStatus("Meta login abhi load ho raha hai. Thori dair baad dobara try karein.");
      return;
    }
    setBusy(true);
    setStatus("");
    setSessionInfo(null);
    lastCodeRef.current = "";
    window.FB.login((response) => {
      setBusy(false);
      const code = response?.authResponse?.code;
      if (code) {
        // Authorization code is deliberately kept in memory only. It must be exchanged
        // by an authenticated server function and must never be stored in browser storage.
        lastCodeRef.current = code;
        setStatus("Meta ne authorization code diya hai. Account ko active karne se pehle secure server-side token exchange configure karna zaroori hai.");
      } else if (response?.status === "not_authorized") {
        setStatus("Aapne Meta authorization complete nahi ki.");
      } else {
        setStatus("Signup window band ho gayi ya authorization complete nahi hua.");
      }
    }, {
      config_id: WHATSAPP_CONFIG_ID,
      response_type: "code",
      override_default_response_type: true,
      extras: signupMode === "coexistence"
        ? { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" }
        : { setup: {} }
    });
  }

  return (
    <section className="form-card whatsapp-integration-card">
      <div className="section-heading">
        <div>
          <h2>WhatsApp Cloud API</h2>
          <p>Client apna WhatsApp Business account Meta ke secure login se connect karega.</p>
        </div>
        <span className="status-pill">{sdkReady ? "Meta SDK Ready" : "Loading Meta..."}</span>
      </div>
      <div className="whatsapp-config-summary">
        <div><small>Meta App ID</small><strong>{META_APP_ID}</strong></div>
        <div><small>Signup Configuration</small><strong>{WHATSAPP_CONFIG_ID}</strong></div>
      </div>
      <label className="whatsapp-mode-label">Connection method</label>
      <select value={signupMode} onChange={e => setSignupMode(e.target.value)} disabled={busy}>
        <option value="coexistence">WhatsApp Business App + Cloud API (Coexistence)</option>
        <option value="cloud">Cloud API only (new/migrated number)</option>
      </select>
      <button type="button" className="gold-button wide" onClick={launchSignup} disabled={!sdkReady || busy}>
        {busy ? "Opening Meta..." : "Connect WhatsApp Account"}
      </button>
      {status && <p className="form-message" role="status">{status}</p>}
      {sessionInfo?.data && (
        <div className="whatsapp-session-info">
          <strong>Meta signup session received</strong>
          <small>Event: {sessionInfo.event || "Received"}</small>
          <small>Phone Number ID: {sessionInfo.data.phone_number_id || "Not returned yet"}</small>
          <small>WhatsApp Business Account ID: {sessionInfo.data.waba_id || "Not returned yet"}</small>
        </div>
      )}
      <p className="field-hint">Security: Meta access tokens browser mein save nahi kiye jate. Secure backend exchange, encrypted token storage, webhook account mapping aur Meta App Review/Tech Provider requirements complete hone ke baad hi messaging active hogi. Abhi WhatsApp Business App se number delete na karein.</p>
    </section>
  );
}
