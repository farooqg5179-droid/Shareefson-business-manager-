import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import "./BizoraDesignSettings.css";

const DEFAULT_STYLE = {
  fieldBackground: "#ffffff",
  fieldText: "#171717",
  labelColor: "#666666",
  borderColor: "#dedede",
  addButton: "#b8941f",
  editButton: "#242424",
  removeButton: "#fff1ef",
  foreground: "#171717",
  background: "#ffffff",
  autoTheme: true
};

const DEFAULT_THEME = {
  id: "bizora-default",
  name: "Bizora Gold",
  foreground: "#171717",
  background: "#ffffff",
  backgroundImageUrl: "",
  headerBackground: "#171717",
  headerText: "#ffffff",
  footerBackground: "#f6f3e8",
  footerText: "#5e4a13",
  headingColor: "#8f6f08",
  bodyTextColor: "#333333",
  headerPosition: "top",
  footerPosition: "bottom",
  applyToMenuPoster: true,
  applyToQuotation: false,
  applyToInvoice: false,
  quotationWatermarkType: "none",
  quotationWatermarkText: "SHAREEF SONS EVENTS ORGANIZER",
  quotationWatermarkOpacity: 10
};

const SHAREEF_SONS_CLASSIC_THEME = {
  ...DEFAULT_THEME,
  id: "shareef-sons-classic",
  name: "Shareef Sons Classic",
  foreground: "#171717",
  background: "#ffffff",
  backgroundImageUrl: "",
  headerBackground: "#171717",
  headerText: "#ffffff",
  footerBackground: "#f7f3e7",
  footerText: "#5e4a13",
  headingColor: "#b8941f",
  bodyTextColor: "#333333",
  applyToMenuPoster: true,
  applyToQuotation: false,
  applyToInvoice: false,
  quotationWatermarkType: "none"
};

const MENU = [
  { id: "custom-fields", title: "Custom Fields Appearance", detail: "Fields, labels, borders and action buttons" },
  { id: "themes", title: "Template Themes", detail: "Header, footer, headings and document colors" }
];

export default function BizoraDesignSettings({ session, onBack }) {
  const [active, setActive] = useState("");
  const [style, setStyle] = useState(DEFAULT_STYLE);
  const [themes, setThemes] = useState([DEFAULT_THEME]);
  const [activeThemeId, setActiveThemeId] = useState(DEFAULT_THEME.id);
  const [themeDraft, setThemeDraft] = useState(DEFAULT_THEME);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const userId = session?.user?.id;

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!userId || !supabase) { setLoading(false); return; }
      const { data, error } = await supabase.from("ss_design_settings")
        .select("custom_fields_style,template_themes,active_theme_id")
        .eq("user_id", userId).maybeSingle();
      if (!alive) return;
      if (error) setMessage(error.message);
      if (data) {
        setStyle({ ...DEFAULT_STYLE, ...(data.custom_fields_style || {}) });
        const loaded = Array.isArray(data.template_themes) && data.template_themes.length ? data.template_themes : [DEFAULT_THEME];
        setThemes(loaded);
        const selected = loaded.find(t => t.id === data.active_theme_id) || loaded[0];
        setActiveThemeId(selected.id);
        setThemeDraft(selected);
      }
      setLoading(false);
    }
    load();
    return () => { alive = false; };
  }, [userId]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--bizora-field-bg", style.fieldBackground);
    root.style.setProperty("--bizora-field-text", style.fieldText);
    root.style.setProperty("--bizora-field-label", style.labelColor);
    root.style.setProperty("--bizora-field-border", style.borderColor);
    root.style.setProperty("--bizora-field-add", style.addButton);
    root.style.setProperty("--bizora-field-edit", style.editButton);
    root.style.setProperty("--bizora-field-remove", style.removeButton);
  }, [style]);

  const selectedTheme = useMemo(() => themes.find(t => t.id === activeThemeId) || DEFAULT_THEME, [themes, activeThemeId]);

  async function persist(nextStyle = style, nextThemes = themes, nextActive = activeThemeId) {
    if (!userId) { setMessage("Please sign in again."); return; }
    setSaving(true);
    setMessage("");
    const payload = {
      user_id: userId,
      custom_fields_style: nextStyle,
      template_themes: nextThemes,
      active_theme_id: nextActive,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabase.from("ss_design_settings").upsert(payload, { onConflict: "user_id" });
    setSaving(false);
    setMessage(error ? error.message : "Changes saved successfully.");
  }

  function updateStyle(key, value) { setStyle(old => ({ ...old, [key]: value })); }
  function updateTheme(key, value) { setThemeDraft(old => ({ ...old, [key]: value })); }

  function newTheme() {
    const palettes = [
      { name: "Emerald", foreground: "#18352d", background: "#ffffff", headerBackground: "#174c3b", headerText: "#ffffff", footerBackground: "#eaf3ee", footerText: "#24543f", headingColor: "#18845b", bodyTextColor: "#344b40" },
      { name: "Royal Blue", foreground: "#1d2b45", background: "#ffffff", headerBackground: "#183a68", headerText: "#ffffff", footerBackground: "#edf2fa", footerText: "#29486e", headingColor: "#2865a8", bodyTextColor: "#35465d" },
      { name: "Burgundy", foreground: "#3c2028", background: "#ffffff", headerBackground: "#642b3b", headerText: "#ffffff", footerBackground: "#f8edf0", footerText: "#6b3545", headingColor: "#9b4058", bodyTextColor: "#4d343b" },
      { name: "Teal", foreground: "#17383b", background: "#ffffff", headerBackground: "#15545a", headerText: "#ffffff", footerBackground: "#e9f4f3", footerText: "#24565a", headingColor: "#16818a", bodyTextColor: "#365256" },
      { name: "Charcoal", foreground: "#242424", background: "#ffffff", headerBackground: "#242424", headerText: "#ffffff", footerBackground: "#f0f0f0", footerText: "#444444", headingColor: "#777777", bodyTextColor: "#444444" }
    ];
    const palette = palettes[(themes.length - 1) % palettes.length];
    const theme = { ...DEFAULT_THEME, ...palette, id: crypto.randomUUID(), name: `${palette.name} Theme ${themes.length + 1}` };
    setThemes(old => [...old, theme]);
    setActiveThemeId(theme.id);
    setThemeDraft(theme);
    setMessage("New theme created. Customize it and save.");
  }

  function chooseTheme(id) {
    const theme = themes.find(t => t.id === id);
    if (!theme) return;
    setActiveThemeId(id);
    setThemeDraft(theme);
  }

  async function uploadThemeBackground(file) {
    if (!file || !userId) return;
    if (!file.type.startsWith("image/")) {
      setMessage("Please choose an image from your phone gallery.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage("Background image must be 8MB or smaller.");
      return;
    }
    setSaving(true);
    setMessage("Uploading background...");
    try {
      const extension = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${userId}/template-backgrounds/${Date.now()}-${crypto.randomUUID() || "image"}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("ss-logos")
        .upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      const { data: signed, error: signedError } = await supabase.storage.from("ss-logos")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (signedError) throw signedError;
      setThemeDraft(old => ({ ...old, backgroundImageUrl: signed.signedUrl, backgroundImagePath: path }));
      setMessage("Background uploaded. Save the theme to keep this design.");
    } catch (error) {
      setMessage(error?.message || "Background upload failed.");
    } finally {
      setSaving(false);
    }
  }

  async function resetToShareefSonsTheme() {
    const next = themes.map(theme => theme.id === SHAREEF_SONS_CLASSIC_THEME.id ? SHAREEF_SONS_CLASSIC_THEME : theme);
    if (!next.some(theme => theme.id === SHAREEF_SONS_CLASSIC_THEME.id)) next.unshift(SHAREEF_SONS_CLASSIC_THEME);
    setThemes(next);
    setActiveThemeId(SHAREEF_SONS_CLASSIC_THEME.id);
    setThemeDraft(SHAREEF_SONS_CLASSIC_THEME);
    await persist(style, next, SHAREEF_SONS_CLASSIC_THEME.id);
    setMessage("Shareef Sons Classic theme restored.");
  }

  function saveTheme() {
    const next = themes.map(t => t.id === themeDraft.id ? themeDraft : t);
    setThemes(next);
    setActiveThemeId(themeDraft.id);
    persist(style, next, themeDraft.id);
  }

  function duplicateTheme() {
    const copy = { ...themeDraft, id: crypto.randomUUID(), name: themeDraft.name + " Copy" };
    const next = [...themes, copy];
    setThemes(next);
    setActiveThemeId(copy.id);
    setThemeDraft(copy);
    persist(style, next, copy.id);
  }

  if (loading) return <div className="bizora-design"><p>Loading design settings...</p></div>;

  return (
    <div className="bizora-design">
      <div className="bizora-design-heading">
        <div><span className="bizora-eyebrow">BIZORA • PERSONALIZATION</span><h2>Design & Appearance</h2><p>Manage custom field styling separately from document themes.</p></div>
        <button className="bizora-secondary" onClick={active ? () => setActive("") : onBack}>{active ? "← Settings" : "← Back"}</button>
      </div>

      {!active && <div className="bizora-settings-list">
        {MENU.map(item => <button className="bizora-settings-item" key={item.id} onClick={() => setActive(item.id)}>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span><b>›</b>
        </button>)}
      </div>}

      {active === "custom-fields" && <section className="bizora-panel">
        <div className="bizora-panel-title"><div><h3>Custom Fields Appearance</h3><p>These colors are for additional fields, not for invoice or menu templates.</p></div><button className="bizora-secondary" onClick={() => setActive("")}>← All Settings</button></div>
        <div className="bizora-color-grid">
          {[
            ["fieldBackground","Field Background"],["fieldText","Field Text"],["labelColor","Label Color"],["borderColor","Border Color"],
            ["addButton","Add Button"],["editButton","Edit Button"],["removeButton","Remove Button"],["foreground","Foreground"],["background","Background"]
          ].map(([key,label]) => <label className="bizora-color-control" key={key}><span>{label}</span><input type="color" value={style[key]} onChange={e => updateStyle(key,e.target.value)} /></label>)}
        </div>
        <label className="bizora-auto"><input type="checkbox" checked={style.autoTheme} onChange={e => updateStyle("autoTheme",e.target.checked)} /> Use automatic theme matching</label>
        <div className="bizora-preview" style={{background:style.background,color:style.foreground}}>
          <span className="bizora-preview-label" style={{color:style.labelColor}}>CUSTOM FIELD PREVIEW</span>
          <label style={{color:style.labelColor}}>Event reference</label>
          <input readOnly value="Example custom field" style={{background:style.fieldBackground,color:style.fieldText,borderColor:style.borderColor}} />
          <div className="bizora-preview-actions"><button style={{background:style.addButton}}>Add</button><button style={{background:style.editButton}}>Edit</button><button style={{background:style.removeButton,color:"#9b2c20"}}>Remove</button></div>
        </div>
        <button className="bizora-primary" disabled={saving} onClick={() => persist()}>{saving ? "Saving..." : "Save & Apply Custom Field Style"}</button>
      </section>}

      {active === "themes" && <section className="bizora-panel">
        <div className="bizora-panel-title"><div><h3>Template Themes</h3><p>Manage document themes independently from custom field appearance.</p></div><button className="bizora-secondary" onClick={() => setActive("")}>← All Settings</button></div>
        <div className="bizora-apply-options">
          <strong>Apply this theme to</strong>
          <label><input type="checkbox" checked={themeDraft.applyToMenuPoster !== false} onChange={e => updateTheme("applyToMenuPoster",e.target.checked)} /> Menu package template / poster</label>
          <label><input type="checkbox" checked={!!themeDraft.applyToQuotation} onChange={e => updateTheme("applyToQuotation",e.target.checked)} /> Quotation paper design (white paper stays white)</label>
          <label><input type="checkbox" checked={!!themeDraft.applyToInvoice} onChange={e => updateTheme("applyToInvoice",e.target.checked)} /> Invoice design</label>
        </div>
        <div className="bizora-watermark-settings">
          <h4>Quotation Watermark</h4>
          <label>Watermark Type<select value={themeDraft.quotationWatermarkType || "none"} onChange={e => updateTheme("quotationWatermarkType",e.target.value)}><option value="none">No watermark</option><option value="logo">Business logo</option><option value="text">Business name</option></select></label>
          {themeDraft.quotationWatermarkType === "text" && <label>Watermark Text<input value={themeDraft.quotationWatermarkText || ""} onChange={e => updateTheme("quotationWatermarkText",e.target.value)} placeholder="Business name" /></label>}
          {themeDraft.quotationWatermarkType !== "none" && <label>Watermark Opacity ({themeDraft.quotationWatermarkOpacity ?? 10}%)<input type="range" min="3" max="25" value={themeDraft.quotationWatermarkOpacity ?? 10} onChange={e => updateTheme("quotationWatermarkOpacity",Number(e.target.value))} /></label>}
          <small>Watermark prints behind the quotation content on a white A4 page.</small>
        </div>
        <div className="bizora-background-upload">
          <div><strong>Template Background Image</strong><small>Choose a background saved in your phone Gallery. JPG, PNG or WEBP, up to 8MB.</small></div>
          <label className="bizora-upload-button">Choose from Gallery<input type="file" accept="image/png,image/jpeg,image/webp,image/*" onChange={e => { const file = e.target.files?.[0]; uploadThemeBackground(file); e.target.value = ""; }} /></label>
          {themeDraft.backgroundImageUrl && <div className="bizora-background-actions"><span>Background image selected</span><button type="button" className="bizora-secondary" onClick={() => updateTheme("backgroundImageUrl","")}>Remove Image</button></div>}
        </div>
        <div className="bizora-theme-toolbar">
          <select value={activeThemeId} onChange={e => chooseTheme(e.target.value)}>{themes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="bizora-secondary" onClick={newTheme}>+ Add New Theme</button>
          <button className="bizora-secondary" onClick={duplicateTheme}>Duplicate</button>
        </div>
        <label className="bizora-text-control">Theme Name<input value={themeDraft.name} onChange={e => updateTheme("name",e.target.value)} /></label>
        <div className="bizora-color-grid">
          {[
            ["foreground","Foreground"],["background","Background"],["headerBackground","Header Background"],["headerText","Header Text"],
            ["footerBackground","Footer Background"],["footerText","Footer Text"],["headingColor","Heading Color"],["bodyTextColor","Body Text"]
          ].map(([key,label]) => <label className="bizora-color-control" key={key}><span>{label}</span><input type="color" value={themeDraft[key]} onChange={e => updateTheme(key,e.target.value)} /></label>)}
        </div>
        <div className="bizora-position-grid">
          <label>Header Position<select value={themeDraft.headerPosition} onChange={e => updateTheme("headerPosition",e.target.value)}><option value="top">Top</option><option value="center">Centered</option></select></label>
          <label>Footer Position<select value={themeDraft.footerPosition} onChange={e => updateTheme("footerPosition",e.target.value)}><option value="bottom">Bottom</option><option value="center">Centered</option></select></label>
        </div>
        <div className="bizora-theme-preview" style={{backgroundColor:themeDraft.background,color:themeDraft.foreground,backgroundImage:themeDraft.backgroundImageUrl ? `linear-gradient(rgba(255,255,255,.78),rgba(255,255,255,.78)),url("${themeDraft.backgroundImageUrl}")` : "none",backgroundSize:"cover",backgroundPosition:"center"}}>
          <header style={{background:themeDraft.headerBackground,color:themeDraft.headerText}}>BUSINESS DOCUMENT HEADER</header>
          <h4 style={{color:themeDraft.headingColor}}>Document Heading</h4><p style={{color:themeDraft.bodyTextColor}}>Live preview of your template text and business details.</p>
          <footer style={{background:themeDraft.footerBackground,color:themeDraft.footerText}}>Footer • Terms & Conditions</footer>
        </div>
        <div className="bizora-theme-actions"><button className="bizora-primary" disabled={saving} onClick={saveTheme}>{saving ? "Saving..." : "Save & Apply Theme"}</button><button type="button" className="bizora-reset-theme" disabled={saving} onClick={resetToShareefSonsTheme}>↺ Reset to Shareef Sons Theme</button></div>
      </section>}

      {message && <p className="bizora-message">{message}</p>}
      <p className="bizora-footnote">Settings are saved to this signed-in account only.</p>
    </div>
  );
}
