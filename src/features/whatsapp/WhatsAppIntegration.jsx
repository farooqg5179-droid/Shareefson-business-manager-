import React, { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

const META_APP_ID = "1381022357216151";
const WHATSAPP_CONFIG_ID = "1526035649413444";
const GRAPH_API_VERSION = "v27.0";

function getSignupAccountData(payload) {
  const data = payload?.data || payload || {};
  const messagingIds = Array.isArray(data.messaging_account_ids)
    ? data.messaging_account_ids
    : [];
  const wabaId = data.waba_id || messagingIds[0] || "";
  return {
    ...data,
    waba_id: wabaId ? String(wabaId) : "",
    phone_number_id: data.phone_number_id ? String(data.phone_number_id) : "",
  };
}

export default function WhatsAppIntegration({ session }) {
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [sessionInfo, setSessionInfo] = useState(null);
  const [signupMode, setSignupMode] = useState("coexistence");
  const codeRef = useRef("");
  const signupDataRef = useRef(null);
  const modeRef = useRef("coexistence");
  const exchangeStartedRef = useRef(false);

  async function completeConnection() {
    const code = codeRef.current;
    const data = signupDataRef.current;
    if (!code || !data?.waba_id || !data?.phone_number_id || exchangeStartedRef.current) return;

    exchangeStartedRef.current = true;
    setBusy(true);
    setStatus("Meta authorization secure server par verify aur save ho rahi hai...");
    try {
      if (!supabase) throw new Error("Supabase client unavailable");
      const { data: result, error } = await supabase.functions.invoke("whatsapp-connect", {
        body: {
          code,
          waba_id: data.waba_id,
          phone_number_id: data.phone_number_id,
          connection_mode: data.is_on_biz_app === true ? "coexistence" : "cloud",
        },
      });
      if (error) throw error;
      if (!result?.connected) throw new Error(result?.error || "Connection failed");
      setStatus(result.webhook_subscribed
        ? "WhatsApp account connect ho gaya aur webhook subscription bhi complete hai."
        : "Account secure save ho gaya, lekin webhook subscription pending hai. Meta permissions check karni hongi.");
      codeRef.current = "";
      signupDataRef.current = null;
    } catch (error) {
      console.error("WhatsApp secure connection failed", error);
      setStatus("Connection complete nahi hui. Meta signup dobara karein. Agar issue rahe to Supabase function logs check karenge.");
    } finally {
      setBusy(false);
      exchangeStartedRef.current = false;
    }
  }

  useEffect(() => {
    let active = true;
    const onMessage = (event) => {
      let hostname = "";
      try {
        hostname = new URL(event.origin).hostname;
      } catch {
        return;
      }
      if (hostname !== "facebook.com" && !hostname.endsWith(".facebook.com")) return;

      let payload = event.data;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload); } catch { return; }
      }
      if (!payload || payload.type !== "WA_EMBEDDED_SIGNUP") return;

      setSessionInfo(payload);
      if (payload.event === "FINISH" || payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        signupDataRef.current = getSignupAccountData(payload);
        setStatus("Meta onboarding complete. Secure token exchange start ho raha hai...");
        void completeConnection();
      } else if (payload.event === "CANCEL") {
        setStatus("WhatsApp setup cancel ho gaya. Koi account connect nahi hua.");
      } else if (payload.event === "ERROR") {
        const errorCode = payload.data?.error_code ? " (Code: " + payload.data.error_code + ")" : "";
        setStatus("Meta ne onboarding error diya" + errorCode + ". Meta setup check karke dobara try karein.");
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
      if (!document.getElementById("facebook-jssdk")) {
        const script = document.createElement("script");
        script.id = "facebook-jssdk";
        script.async = true;
        script.defer = true;
        script.crossOrigin = "anonymous";
        script.src = "https://connect.facebook.net/en_US/sdk.js";
        script.onerror = () => active && setStatus("Meta SDK load nahi hua. Internet check karke refresh karein.");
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
      setStatus("Meta login load ho raha hai. Thori dair baad try karein.");
      return;
    }

    setBusy(true);
    setStatus("");
    setSessionInfo(null);
    codeRef.current = "";
    signupDataRef.current = null;
    exchangeStartedRef.current = false;
    modeRef.current = signupMode;

    const extras = signupMode === "coexistence"
      ? { version: "v5" }
      : {
          version: "v5",
          features: [{ name: "whatsapp_business_app_onboarding", enabled: false }],
        };

    window.FB.login((response) => {
      setBusy(false);
      const code = response?.authResponse?.code;
      if (code) {
        codeRef.current = code;
        setStatus("Authorization code receive ho gaya. Signup details ka intezar hai...");
        void completeConnection();
      } else {
        const status = response?.status || "unknown";
        const errorCode = response?.error?.code ? " | Code: " + response.error.code : "";
        const errorMessage = response?.error?.message ? " | " + response.error.message : "";
        console.warn("Meta FB.login response", { status, errorCode: response?.error?.code || null, errorMessage: response?.error?.message || null });
        setStatus("Meta login response: " + status + errorCode + errorMessage + ". Chrome browser mein dobara try karein.");
      }
    }, {
      auth_type: "rerequest",
      config_id: WHATSAPP_CONFIG_ID,
      response_type: "code",
      override_default_response_type: true,
      extras,
    });
  }

  const sessionData = sessionInfo ? getSignupAccountData(sessionInfo) : null;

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
        <div><small>Embedded Signup</small><strong>V5</strong></div>
      </div>
      <label className="whatsapp-mode-label">Connection method</label>
      <select value={signupMode} onChange={e => setSignupMode(e.target.value)} disabled={busy}>
        <option value="coexistence">WhatsApp Business App + Cloud API (Coexistence)</option>
        <option value="cloud">Cloud API only (new/migrated number)</option>
      </select>
      <button type="button" className="gold-button wide" onClick={launchSignup} disabled={!sdkReady || busy}>
        {busy ? "Connecting..." : "Connect WhatsApp Account"}
      </button>
      {status && <p className="form-message" role="status">{status}</p>}
      {sessionData && (
        <div className="whatsapp-session-info">
          <strong>Meta signup session received</strong>
          <small>Event: {sessionInfo.event || "Received"}</small>
          <small>Phone Number ID: {sessionData.phone_number_id || "Not returned yet"}</small>
          <small>WhatsApp Business Account ID: {sessionData.waba_id || "Not returned yet"}</small>
          {typeof sessionData.is_on_biz_app === "boolean" && (
            <small>WhatsApp Business App: {sessionData.is_on_biz_app ? "Yes, Coexistence" : "No"}</small>
          )}
        </div>
      )}
      <p className="field-hint">Access token browser mein save nahi hota. Apna existing WhatsApp Business number disconnect ya delete na karein.</p>
    </section>
  );
}
