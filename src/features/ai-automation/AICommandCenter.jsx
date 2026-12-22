import React, { useEffect, useRef, useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { supabase } from "../../lib/supabase";
import { confirmAIAutomation, previewAIAutomation } from "./aiAutomationService";
import "./aiAutomation.css";

function prettyData(data) {
  if (data === null || data === undefined) return null;

  // Multi-action responses wrap real records inside each action's "data".
  // Flatten those wrappers so the UI shows the booking/customer/invoice itself.
  if (Array.isArray(data)) {
    return data.flatMap(item => {
      if (item && typeof item === "object" && Array.isArray(item.data)) {
        return item.data.map(record => ({
          ...record,
          _result_title: item.title || item.action || "",
          _result_message: item.message || "",
        }));
      }
      if (item && typeof item === "object" && item.data && typeof item.data === "object") {
        const inner = item.data;
        const looksLikeRecord = Boolean(
          inner.event_date || inner.event_type || inner.venue ||
          inner.customer_name || inner.customer_id || inner.invoice_number ||
          inner.quotation_number || inner.phone || inner.reminder_date
        );
        if (looksLikeRecord) {
          return [{ ...inner, _result_title: item.title || item.action || "" }];
        }
      }
      return [item];
    });
  }
  if (typeof data === "object") {
    if (Array.isArray(data.data)) return prettyData(data.data);
    return [data];
  }
  return null;
}

function displayValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function labelFor(key) {
  return String(key || "").replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

function speakText(text) {
  if (!text || typeof window === "undefined") return false;
  const synth = window.speechSynthesis;
  if (!synth || typeof window.SpeechSynthesisUtterance === "undefined") return false;
  try {
    synth.cancel();
    const utterance = new window.SpeechSynthesisUtterance(String(text));
    utterance.lang = /[\u0600-\u06ff]/.test(String(text)) ? "ur-PK" : "en-PK";
    utterance.rate = 0.95;
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

function AIQuotationPoster({ data, session }) {
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const template = data?.template_data;
  if (!template || data?.type !== "simple_quotation_draft") return null;
  const money = value => "Rs. " + Number(value || 0).toLocaleString("en-PK");
  async function saveToGallery() {
    const userId = session?.user?.id;
    if (!userId) { setSaveMessage("Please sign in again to save this design."); return; }
    setSaving(true); setSaveMessage("");
    const title = String(template.name || data.template_name || "AI Quotation").trim();
    const templateData = {
      ...template, name: title, headline: template.headline || "MENU QUOTATION",
      badge: template.badge || "CUSTOMER QUOTATION",
      menu_sections: (template.menu_sections || []).map((section, index) => ({
        ...section, id: section.id || "ai-section-" + index,
        items: (section.items || []).map((item, itemIndex) => ({ ...item, id: item.id || "ai-item-" + index + "-" + itemIndex, detail: item.detail || "" }))
      })),
      inclusions: Array.isArray(template.inclusions) ? template.inclusions : [],
      logo_url: template.logo_url || "", theme: "gold"
    };
    const { error } = await supabase.from("ss_menu_templates").insert({ user_id: userId, name: title, template_data: templateData, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) { setSaveMessage("Could not save to Template Gallery: " + error.message); return; }
    setSaved(true); setSaveMessage("Saved to Template Gallery. Find it in Menu Templates to reuse it.");
  }
  async function exportPoster() {
    const node = document.getElementById("ss-ai-quotation-poster");
    if (!node) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(node, { scale: 3, backgroundColor: "#fbf8ef", useCORS: true });
      const pdf = new jsPDF("p", "mm", "a4");
      const width = 190, height = canvas.height * width / canvas.width;
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 10, 10, width, height);
      pdf.save("shareef-sons-quotation.pdf");
    } finally { setExporting(false); }
  }
  return <section className="ss-ai-quotation-wrap">
    <div className="ss-ai-quotation-toolbar"><div><b>Quotation Design</b><small>Template: {data.template_name || template.name}</small></div><div className="ss-ai-quotation-actions"><button type="button" className="ss-ai-save-template" onClick={saveToGallery} disabled={saving || saved}>{saved ? "Saved to Template Gallery" : saving ? "Saving..." : "Save to Template Gallery"}</button><button type="button" onClick={exportPoster} disabled={exporting}>{exporting ? "Preparing PDF..." : "Download Quotation PDF"}</button></div></div>{saveMessage && <p className="ss-ai-save-message" role="status">{saveMessage}</p>}
    <article id="ss-ai-quotation-poster" className="ss-ai-quotation-poster">
      <div className="ss-ai-quotation-frame">
        <div className="ss-ai-quotation-brand">{template.logo_url ? <img src={template.logo_url} alt="Shareef Sons logo"/> : <div className="ss-ai-quotation-monogram">SS</div>}<div><b>{template.business_name || "SHAREEF SONS"}</b><small>EVENTS ORGANIZER</small></div></div>
        <div className="ss-ai-quotation-rule"/>
        <span className="ss-ai-quotation-ribbon">{template.badge || "CUSTOMER QUOTATION"}</span>
        <h2>{template.headline || "MENU QUOTATION"}</h2>
        <p className="ss-ai-quotation-sub">{template.subheadline || "Prepared by Shareef Sons Events Organizer"}</p>
        {data.guests ? <p className="ss-ai-quotation-guests">{Number(data.guests).toLocaleString("en-PK")} GUESTS</p> : null}
        <div className="ss-ai-quotation-menu">{(template.menu_sections || []).map((section,index) => <section key={section.id || index}><h3>{section.title || "MENU"}</h3>{(section.items || []).map((item,i) => <div className="ss-ai-quotation-item" key={item.id || i}><b>{item.name}</b>{item.detail && <small>{item.detail}</small>}</div>)}</section>)}</div>
        {template.inclusions?.length > 0 && <div className="ss-ai-quotation-inclusions"><h3>PACKAGE INCLUDES</h3><div>{template.inclusions.map((item,i)=><span key={i}>✦ {item}</span>)}</div></div>}
        {(data.per_head_price || data.package_total || data.known_items_total) ? <div className="ss-ai-quotation-total">
          {data.per_head_price ? <div><span>Per Head</span><b>{money(data.per_head_price)}</b></div> : null}
          {data.package_total ? <div><span>Estimated Total</span><b>{money(data.package_total)}</b></div> : null}
          {!data.package_total && data.known_items_total ? <div><span>Known Items Total</span><b>{money(data.known_items_total)}</b></div> : null}
        </div> : null}
        {data.missing_rates?.length > 0 && <p className="ss-ai-quotation-note">Rate confirmation required: {data.missing_rates.join(", ")}</p>}
        {template.footer && <p className="ss-ai-quotation-footer">{template.footer}</p>}
        <div className="ss-ai-quotation-contact">{template.phone || "0311-7400125"}　|　{template.whatsapp_number || "0306-7095007"}</div>
        {template.terms && <small className="ss-ai-quotation-terms">{template.terms}</small>}
      </div>
    </article>
  </section>;
}

export default function AICommandCenter({ session }) {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);
  // Keep conversation history isolated per signed-in account on shared devices.
  const historyStorageKey = `ss_ai_chat_history_v1_${session?.user?.id || "guest"}`;
  const [chatHistory, setChatHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(historyStorageKey) || "[]"); } catch { return []; }
  });
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => {
    try { localStorage.setItem(historyStorageKey, JSON.stringify(chatHistory.slice(-60))); } catch {}
  }, [chatHistory, historyStorageKey]);

  useEffect(() => {
    return () => {
      try { mediaRecorderRef.current?.stop(); } catch {}
      streamRef.current?.getTracks?.().forEach(track => track.stop());
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  async function preview(voiceBlob = null) {
    if (!voiceBlob && !message.trim()) return;
    setLoading(true);
    setError("");
    const userText = voiceBlob ? (message.trim() || "Voice command") : message.trim();
    const priorTurns = chatHistory.slice(-12).map(turn => `${turn.role === "user" ? "User" : "Assistant"}: ${turn.text}`).join("\n");
    const contextualMessage = priorTurns ? `Previous conversation (continue it; do not forget these details):\n${priorTurns}\n\nLatest user message: ${userText}` : userText;
    try {
      const response = await previewAIAutomation(contextualMessage, voiceBlob);
      // The Edge Function may return the action details nested under plan/result.
      const normalized = response?.result
        ? {
            ...response,
            title: response.title || response.plan?.title || "AI Automation Result",
            summary: response.summary || response.plan?.summary || response.result?.summary || response.result?.message || "",
            message: response.message || response.result?.message || "",
            action: response.action || response.plan?.action || "",
            steps: response.steps || response.plan?.steps || [],
            data: response.data ?? response.result?.data ?? response.plan?.data ?? null,
            requires_confirmation: response.requires_confirmation ?? response.plan?.requires_confirmation ?? false,
            confirmation_message: response.confirmation_message || response.plan?.confirmation_message || "",
            voice_transcript: response.voice_transcript || response.transcript || "",
          }
        : response;
      setResult(normalized);
      setChatHistory(previous => [...previous, { role: "user", text: normalized.voice_transcript || userText, at: new Date().toISOString() }, { role: "assistant", text: normalized.summary || normalized.message || normalized.title || "AI response received.", at: new Date().toISOString(), result: normalized }].slice(-60));
      if (normalized.voice_transcript) setMessage(normalized.voice_transcript);
      const spoken = normalized.summary || normalized.title || normalized.message;
      if (spoken) speakText(spoken);
    } catch (e) {
      setError(e.message || "AI automation failed.");
      setChatHistory(previous => [...previous, { role: "user", text: userText, at: new Date().toISOString() }, { role: "assistant", text: e.message || "AI automation failed.", at: new Date().toISOString(), isError: true }].slice(-60));
    } finally {
      setLoading(false);
    }
  }

  async function startVoice() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported on this Android WebView.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported?.(type)) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      recorder.ondataavailable = event => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        const blobType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        if (blob.size < 1000) {
          setError("Voice recording bohat short thi. Dobara bolain.");
          return;
        }
        await preview(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (e) {
      setError(e?.message || "Microphone permission required.");
    }
  }

  function stopVoice() {
    setRecording(false);
    try { mediaRecorderRef.current?.stop(); } catch {}
    mediaRecorderRef.current = null;
  }

  async function confirm() {
    if (!result?.log_id) return;
    setConfirming(true);
    setError("");
    try {
      const response = await confirmAIAutomation(result.log_id);
      const executed = response?.result
        ? {
            ...response,
            title: response.title || response.plan?.title || "AI Automation Result",
            summary: response.summary || response.result?.message || "",
            message: response.message || response.result?.message || "",
            action: response.action || response.plan?.action || "",
            steps: response.steps || response.plan?.steps || [],
            data: response.data ?? response.result?.data ?? response.plan?.data ?? null,
            requires_confirmation: Boolean(response.requires_confirmation),
            confirmation_message: response.confirmation_message || response.plan?.confirmation_message || "",
          }
        : response;
      setResult(executed);
      speakText(executed.summary || executed.message || "Action completed.");
    } catch (e) {
      setError(e.message || "AI automation execution failed.");
    } finally {
      setConfirming(false);
    }
  }

  function readResult() {
    const dataText = result?.data
      ? (Array.isArray(result.data) ? result.data : [result.data])
          .map((item, index) => {
            if (item && typeof item === "object") {
              const parts = Object.entries(item)
                .filter(([, value]) => value !== null && value !== undefined && value !== "")
                .map(([key, value]) => `${key.replaceAll("_", " ")}: ${typeof value === "object" ? JSON.stringify(value) : value}`);
              return `Result ${index + 1}. ${parts.join(". ")}`;
            }
            return String(item);
          }).join(". ")
      : "";
    const stepsText = Array.isArray(result?.steps) ? result.steps.join(". ") : "";
    const textToRead = [
      result?.summary,
      result?.title,
      result?.message,
      result?.confirmation_message,
      result?.action ? `Action: ${result.action}` : "",
      stepsText,
      dataText,
    ].filter(value => typeof value === "string" && value.trim()).join(". ");
    const fallbackText = result ? JSON.stringify(result, null, 2) : "";
    const finalText = textToRead || fallbackText;
    if (!finalText) {
      setError("AI response khali hai. Dobara command chala kar dekhein.");
      return;
    }
    if (!speakText(finalText)) {
      setError("Is Android WebView mein voice reading available nahi. Result neeche text mein mojood hai.");
    } else {
      setError("");
    }
  }

  const needsConfirmation = Boolean(result?.requires_confirmation);
  const rows = prettyData(result?.data);

  return (
    <section className="ai-command-center">
      <div className="ai-command-header">
        <div>
          <span className="ai-command-badge">BIZORA INTELLIGENCE</span>
          <h2>AI Business Assistant</h2>
          <p>Your business co-pilot for customers, bookings, quotations, invoices and financial insights. Review every important action before it runs.</p>
        </div>
        <button type="button" className="ai-header-clear" onClick={() => { setChatHistory([]); setResult(null); setError(""); }} disabled={loading || confirming} aria-label="Clear conversation">Clear chat</button>
      </div>

      <div className="ai-chat-history" aria-live="polite">
        {chatHistory.length === 0 ? <p className="ai-chat-empty">Aapki AI conversation yahan save hoti rahegi. Naya sawal poochain; pichli chat remove nahi hogi.</p> : chatHistory.map((turn, index) => (
          <div className={`ai-chat-message ${turn.role === "user" ? "is-user" : "is-assistant"}`} key={`${turn.at || "turn"}-${index}`}>
            <span>{turn.role === "user" ? "You" : "SS Assistant"}</span>
            <p>{turn.text}</p>
          </div>
        ))}
      </div>

      <div className="ai-quick-prompts" aria-label="Quick AI commands">
        <span>TRY A COMMAND</span>
        <div>
          <button type="button" onClick={() => setMessage("Aaj ki daily business briefing do.")}>Daily briefing</button>
          <button type="button" onClick={() => setMessage("Meri upcoming bookings list karo.")}>Upcoming bookings</button>
          <button type="button" onClick={() => setMessage("Pending invoices aur customer balances summarize karo.")}>Pending balances</button>
          <button type="button" onClick={() => setMessage("Is month ki income, recorded payments aur expenses ka summary do. Profit ka claim tabhi karna jab records fully reconcile hon.")}>Financial summary</button>
          <button type="button" onClick={() => setMessage("100 guests ke liye menu quotation prepare karo. Saved menu rates use karna, prices invent mat karna.")}>Prepare quotation</button>
        </div>
      </div>

      <textarea
        value={message}
        onChange={e => setMessage(e.target.value)}
        placeholder='Example: "Ahmed ki wedding booking find karo aur invoice prepare karo."'
        rows={4}
      />

      <div className="ai-command-actions">
        <button type="button" onClick={() => preview()} disabled={loading || confirming || !message.trim()}>
          {loading ? "Thinking..." : "Run AI"}
        </button>
        <button
          type="button"
          className={recording ? "voice-recording" : "voice-button"}
          onClick={recording ? stopVoice : startVoice}
          disabled={loading || confirming}
        >
          {recording ? "⏹ Stop & Process" : "🎙️ Speak"}
        </button>
        {needsConfirmation && (
          <button type="button" className="confirm" onClick={confirm} disabled={confirming}>
            {confirming ? "Executing..." : "Confirm & Execute"}
          </button>
        )}
      </div>

      {recording && <div className="ai-voice-status">🎙️ Listening... Roman Urdu, Urdu, English ya mixed language mein bol sakte hain.</div>}
      {error && <div className="ai-command-error">{error}</div>}

      {result && (
        <div className="ai-command-result">
          <div className="ai-result-title">{result.title || "AI Automation Result"}</div>
          {result.summary && <p>{result.summary}</p>}

          {result.voice_transcript && (
            <div className="ai-transcript">
              <strong>Voice command:</strong> {result.voice_transcript}
            </div>
          )}

          <div className="ai-result-actions">
            <button type="button" className="secondary-button ai-read-result-button" onClick={readResult}>
              🔊 Read Automation Results
            </button>
          </div>

          {result.action && (
            <div className="ai-result-meta">
              <span>Action: {result.action.replaceAll("_", " ")}</span>
              {result.executed && <span>Completed</span>}
            </div>
          )}

          {Array.isArray(result.steps) && result.steps.length > 0 && (
            <ol>{result.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
          )}

          {result.requires_confirmation && (
            <div className="ai-confirm-box">
              <strong>Admin confirmation required</strong>
              <span>{result.confirmation_message || "Please confirm before this action is executed."}</span>
            </div>
          )}

          {result.message && <div className="ai-result-message">{result.message}</div>}

          {result.data?.type === "simple_quotation_draft" && <AIQuotationPoster data={result.data} session={session} />}

          {rows && rows.length > 0 && (
            <div className="ai-readable-results">
              <div className="ai-results-heading">
                <span>FOUND RECORDS</span>
                <strong>{rows.length} {rows.length === 1 ? "record" : "records"}</strong>
              </div>
              {rows.slice(0, 10).map((row, index) => {
                const isBooking = Boolean(row.event_type || row.event_date || row.venue || row.booking_date);
                const amount = Number(row.total_amount ?? row.total ?? 0);
                const advance = Number(row.advance_amount ?? row.advance ?? 0);
                const remaining = Number(row.remaining_amount ?? row.remaining ?? Math.max(0, amount - advance));
                const status = row.booking_status || row.status || "Record found";
                return (
                  <article className="ai-result-card" key={row.id || index}>
                    <div className="ai-card-topline">
                      <span className="ai-card-kind">{isBooking ? "📅 BOOKING" : row.phone ? "👤 CUSTOMER" : "📄 BUSINESS RECORD"}</span>
                      <span className={/complete|paid/i.test(status) ? "ai-status-pill is-done" : "ai-status-pill"}>{status}</span>
                    </div>
                    <h3>{row.customer_name || row.name || row.event_type || row.title || row._result_title || "Business Record"}</h3>
                    {isBooking && <div className="ai-event-name">{row.event_type || "Event"}{row.package_name ? " · " + row.package_name : ""}</div>}
                    <div className="ai-card-details">
                      {row.phone && <div className="ai-detail"><span>Phone</span><strong>{displayValue(row.phone)}</strong></div>}
                      {row.event_date && <div className="ai-detail"><span>Event date</span><strong>{displayValue(row.event_date)}</strong></div>}
                      {row.event_time && row.event_time !== "00:00:00" && <div className="ai-detail"><span>Time</span><strong>{String(row.event_time).slice(0, 5)}</strong></div>}
                      {row.venue && <div className="ai-detail"><span>Venue</span><strong>{displayValue(row.venue)}</strong></div>}
                      {row.services && <div className="ai-detail ai-detail-wide"><span>Services</span><strong>{displayValue(row.services)}</strong></div>}
                      {Object.entries(row)
                        .filter(([key, value]) => !["_result_title","_result_message","id","user_id","customer_id","booking_id","invoice_id","event_type","event_date","event_time","venue","services","customer_name","name","title","package_name","phone","total_amount","total","advance_amount","advance","remaining_amount","remaining","booking_status","status","created_at","updated_at","custom_data","attachments","items","next_bookings"].includes(key) && value !== null && value !== "" && typeof value !== "object")
                        .slice(0, 10)
                        .map(([key, value]) => <div className="ai-detail" key={key}><span>{labelFor(key)}</span><strong>{displayValue(value)}</strong></div>)}
                      {Array.isArray(row.next_bookings) && row.next_bookings.length > 0 && (
                        <div className="ai-detail ai-detail-wide"><span>Next bookings</span><strong>{row.next_bookings.map(b => `${b.customer_name || b.event_type || "Event"} — ${b.event_date || "Date not set"}`).join(" · ")}</strong></div>
                      )}
                    </div>
                    {(row.total_amount !== undefined || row.advance_amount !== undefined || row.remaining_amount !== undefined) && (
                      <div className="ai-money-strip">
                        <div><span>Total</span><strong>Rs. {amount.toLocaleString("en-PK")}</strong></div>
                        <div><span>Advance</span><strong>Rs. {advance.toLocaleString("en-PK")}</strong></div>
                        <div><span>Remaining</span><strong>Rs. {remaining.toLocaleString("en-PK")}</strong></div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {result.data && !rows && <pre>{JSON.stringify(result.data, null, 2)}</pre>}
          {!result.summary && !result.title && !result.message && !result.steps?.length && !result.data && (
            <pre className="ai-raw-result">{JSON.stringify(result, null, 2)}</pre>
          )}
        </div>
      )}
    </section>
  );
}
