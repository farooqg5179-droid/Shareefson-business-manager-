import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import "./menuTemplateStudio.css";

const makeItem = () => ({ id: crypto.randomUUID(), name: "", detail: "" });
const fresh = () => ({
  name: "Special Winter Offer",
  headline: "SPECIAL WINTER OFFER",
  subheadline: "A complete event experience",
  badge: "LIMITED TIME OFFER",
  package_type: "Per Head Package",
  per_head_price: "",
  package_price: "",
  minimum_guests: "",
  menu_sections: [{ id: crypto.randomUUID(), title: "MENU", items: [makeItem()] }],
  inclusions: ["Fresh naan / roti", "Fresh salad", "Cold drink & water", "Waiters & service", "Stage, tent & lighting"],
  footer: "BOOK YOUR EVENT WITH SHAREEF SONS",
  terms: "Terms & conditions apply. Menu and availability subject to confirmation.",
  show_rates: false,
  theme: "gold"
});
const money = n => "Rs. " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 0 });
const cleanSections = sections => Array.isArray(sections) && sections.length ? sections.map(s => ({ ...s, id: s.id || crypto.randomUUID(), items: (s.items || []).map(i => ({ ...i, id: i.id || crypto.randomUUID() })) })) : fresh().menu_sections;

export default function MenuTemplateStudio({ businessProfile = {}, session }) {
  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [savedMenu, setSavedMenu] = useState([]);
  const [selectedSavedMenu, setSelectedSavedMenu] = useState("");
  const [customService, setCustomService] = useState("");
  const [designTheme, setDesignTheme] = useState(null);
  const userId = session?.user?.id;

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setMessage("Please sign in again."); return; }
    setLoading(true);
    const [{ data, error }, menuResult] = await Promise.all([
      supabase.from("ss_menu_templates").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
      supabase.from("ss_menu_pricing").select("id,item_name,category,price_per_unit,price_unit").eq("user_id", userId).eq("is_active", true).order("item_name").limit(500)
    ]);
    if (error) setMessage(error.message); else setTemplates(data || []);
    if (!menuResult.error) setSavedMenu(menuResult.data || []);
    setLoading(false);
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let alive = true;
    async function loadDesignTheme() {
      if (!userId) return;
      const { data } = await supabase.from("ss_design_settings")
        .select("template_themes,active_theme_id").eq("user_id", userId).maybeSingle();
      if (!alive || !data) return;
      const themes = Array.isArray(data.template_themes) ? data.template_themes : [];
      const selected = themes.find(theme => theme.id === data.active_theme_id) || themes[0];
      if (selected) setDesignTheme(selected.applyToMenuPoster === false ? null : selected);
    }
    loadDesignTheme();
    return () => { alive = false; };
  }, [userId]);

  const perHeadTotal = useMemo(() => Number(form?.per_head_price || 0) * Number(form?.minimum_guests || 0), [form]);
  function update(key, value) { setForm(old => ({ ...old, [key]: value })); }
  function newTemplate() { setEditingId(null); setForm(fresh()); setMessage(""); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function editTemplate(row) {
    const d = row.template_data || {};
    setEditingId(row.id);
    setForm({ ...fresh(), ...d, name: row.name || d.name, menu_sections: cleanSections(d.menu_sections), inclusions: Array.isArray(d.inclusions) ? d.inclusions : [] });
    setMessage(""); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function updateSection(sectionIndex, key, value) {
    setForm(old => ({ ...old, menu_sections: old.menu_sections.map((section, i) => i === sectionIndex ? { ...section, [key]: value } : section) }));
  }
  function updateItem(sectionIndex, itemIndex, key, value) {
    setForm(old => ({ ...old, menu_sections: old.menu_sections.map((section, si) => si !== sectionIndex ? section : { ...section, items: section.items.map((item, ii) => ii === itemIndex ? { ...item, [key]: value } : item) }) }));
  }
  function addSection() { update("menu_sections", [...form.menu_sections, { id: crypto.randomUUID(), title: "MORE ITEMS", items: [makeItem()] }]); }
  function addItem(si) { updateSection(si, "items", [...form.menu_sections[si].items, makeItem()]); }
  function addSavedMenuItem() {
    const selected = savedMenu.find(item => String(item.id) === String(selectedSavedMenu));
    if (!selected) return;
    const targetIndex = Math.max(0, form.menu_sections.length - 1);
    updateSection(targetIndex, "items", [...form.menu_sections[targetIndex].items, { ...makeItem(), name: selected.item_name, detail: selected.price_per_unit ? money(selected.price_per_unit) + (selected.price_unit ? " / " + selected.price_unit : "") : "" }]);
    setSelectedSavedMenu("");
  }
  function addCustomService() {
    const value = customService.trim();
    if (!value) return;
    if (!form.inclusions.some(item => item.toLowerCase() === value.toLowerCase())) update("inclusions", [...form.inclusions, value]);
    setCustomService("");
  }
  function toggleInclusion(value) { update("inclusions", form.inclusions.includes(value) ? form.inclusions.filter(x => x !== value) : [...form.inclusions, value]); }

  async function saveTemplate(e) {
    e?.preventDefault?.();
    const activeUserId = session?.user?.id;
    if (!activeUserId) { setMessage("Save failed: session missing. Please sign in again."); return; }
    if (!supabase) { setMessage("Save failed: Supabase is not configured."); return; }
    if (!form?.name?.trim()) { setMessage("Template name is required."); return; }
    if (!form.menu_sections.some(section => section.items.some(item => item.name.trim())) && !form.inclusions.length && !form.per_head_price && !form.package_price) {
      setMessage("Add at least one menu item, service, or package price before saving."); return;
    }
    setSaving(true); setMessage("");
    try {
      const templateData = {
        ...form,
        name: form.name.trim(),
        logo_url: businessProfile.logo_url || form.logo_url || "",
        business_name: businessProfile.business_name || "SHAREEF SONS",
        phone: businessProfile.phone || "0311-7400125",
        whatsapp_number: businessProfile.whatsapp_number || "0306-7095007",
        menu_sections: form.menu_sections.map(section => ({
          ...section, items: section.items.filter(item => item.name.trim())
        }))
      };
      const payload = {
        user_id: activeUserId,
        name: form.name.trim(),
        template_data: templateData,
        updated_at: new Date().toISOString()
      };
      let savedRow, error;
      if (editingId) {
        const result = await supabase.from("ss_menu_templates").update(payload)
          .eq("id", editingId).eq("user_id", activeUserId)
          .select("*").single();
        savedRow = result.data; error = result.error;
      } else {
        const result = await supabase.from("ss_menu_templates").insert(payload)
          .select("*").single();
        savedRow = result.data; error = result.error;
      }
      if (error) throw error;
      if (!savedRow?.id) throw new Error("Supabase did not return the saved template record.");
      setTemplates(current => [savedRow, ...current.filter(row => row.id !== savedRow.id)]);
      setMessage("Saved successfully to Template Gallery.");
      setForm(null); setEditingId(null);
      await load();
    } catch (error) {
      console.error("Template save failed:", error);
      setMessage("Save failed: " + (error?.message || "Unknown Supabase error"));
    } finally {
      setSaving(false);
    }
  }
  async function deleteTemplate(row) {
    if (!window.confirm("Delete this saved design?")) return;
    const { error } = await supabase.from("ss_menu_templates").delete().eq("id", row.id).eq("user_id", userId);
    if (error) setMessage(error.message); else { setMessage("Design deleted."); await load(); }
  }
  async function exportPdf() {
    const node = document.getElementById("ss-menu-package-poster");
    if (!node) return;
    setExporting(true);
    try {
      const canvas = await html2canvas(node, { scale: 3, backgroundColor: "#fbf8ef", useCORS: true });
      const pdf = new jsPDF("p", "mm", "a4");
      const width = 190, height = canvas.height * width / canvas.width;
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 10, 10, width, height);
      pdf.save((form.name || "shareef-sons-package").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".pdf");
    } catch (e) { setMessage(e?.message || "PDF export failed."); }
    finally { setExporting(false); }
  }

  return <main className="dashboard ss-template-studio">
    <header className="ss-template-head"><div><p className="ss-eyebrow">SHAREEF SONS EVENTS ORGANIZER</p><h2>Menu & Package Designer</h2><span>Design once. Save forever. Reuse for every offer.</span></div><button type="button" className="secondary-button" onClick={load}>Refresh</button></header>
    {form ? <div className="ss-studio-layout">
      <form id="ss-template-save-form" className="form-card ss-studio-form" onSubmit={saveTemplate}>
        <div className="ss-form-title"><h3>{editingId ? "Edit Saved Design" : "Create Package Design"}</h3><div className="ss-form-top-actions"><button type="submit" className="gold-button" disabled={saving}>{saving ? "Saving..." : "Save Template"}</button><button type="button" className="secondary-button" onClick={() => { setForm(null); setEditingId(null); }}>Close</button></div></div>
        <label>Saved template name</label><input value={form.name} onChange={e => update("name", e.target.value)} required placeholder="Special Winter Offer"/>
        <h4>Poster Content</h4>
        <label>Main heading</label><input value={form.headline} onChange={e => update("headline", e.target.value)} placeholder="SPECIAL WINTER OFFER"/>
        <label>Short tagline</label><input value={form.subheadline} onChange={e => update("subheadline", e.target.value)} placeholder="A complete event experience"/>
        <label>Offer ribbon</label><input value={form.badge} onChange={e => update("badge", e.target.value)} placeholder="LIMITED TIME OFFER"/>
        <label>Package style</label><select value={form.package_type} onChange={e => update("package_type", e.target.value)}><option>Per Head Package</option><option>Complete Package</option><option>Custom Menu</option><option>Special Offer</option></select>
        <div className="ss-two-col"><div><label>Per head price (optional)</label><input type="number" min="0" value={form.per_head_price} onChange={e => update("per_head_price", e.target.value)} placeholder="1500"/></div><div><label>Minimum guests (optional)</label><input type="number" min="1" value={form.minimum_guests} onChange={e => update("minimum_guests", e.target.value)} placeholder="200"/></div></div>
        <label>Complete package price (optional)</label><input type="number" min="0" value={form.package_price} onChange={e => update("package_price", e.target.value)} placeholder="Leave blank if not needed"/>
        <h4>Menu Sections</h4>
        <div className="ss-saved-menu-picker">
          <label htmlFor="ss-saved-menu-select">Add from Saved Menu / Pricing</label>
          <div className="ss-saved-menu-controls">
            <select id="ss-saved-menu-select" value={selectedSavedMenu} onChange={e => setSelectedSavedMenu(e.target.value)}>
              <option value="">Select a saved menu item...</option>
              {savedMenu.map(item => <option key={item.id} value={item.id}>{item.item_name}{item.price_per_unit ? " · " + money(item.price_per_unit) + (item.price_unit ? " / " + item.price_unit : "") : ""}</option>)}
            </select>
            <button type="button" className="secondary-button" onClick={addSavedMenuItem} disabled={!selectedSavedMenu}>＋ Add Selected</button>
          </div>
          <small>Saved items can be selected here, or type any new item manually below.</small>
        </div>
        {form.menu_sections.map((section, si) => <div className="ss-item-editor" key={section.id}>
          <label>Section heading</label><input value={section.title} onChange={e => updateSection(si, "title", e.target.value)} placeholder="MAIN MENU"/>
          {section.items.map((item, ii) => <div className="ss-poster-item-editor" key={item.id}>
            <input value={item.name} onChange={e => updateItem(si, ii, "name", e.target.value)} placeholder="Chicken Qorma"/>
            <input value={item.detail || ""} onChange={e => updateItem(si, ii, "detail", e.target.value)} placeholder="Optional description / serving detail"/>
            <button type="button" className="mini-danger" onClick={() => updateSection(si, "items", section.items.filter((_, index) => index !== ii))}>Remove</button>
          </div>)}
          <button type="button" className="secondary-button" onClick={() => addItem(si)}>＋ Add menu item</button>
          <button type="button" className="mini-danger" onClick={() => update("menu_sections", form.menu_sections.filter((_, index) => index !== si))}>Remove section</button>
        </div>)}
        <button type="button" className="secondary-button" onClick={addSection}>＋ Add menu section</button>
        <h4>Other Services & Add-ons</h4>
        <p className="ss-custom-service-help">Choose a service or add any client-specific requirement, even if it is not already saved.</p>
        <div className="ss-inclusion-options">{["Fresh naan / roti","Fresh salad","Cold drink & water","Waiters & service","Stage","Tent","Lighting","Generator","Tables & chairs","Decoration","Ice cream","Setup & management","Chokhat / Entrance Gate","SMD Screen","LED Wall","Sound System","DJ / Music","Stage Truss","Floral Decoration","Photography","Videography","Generator Backup","VIP Seating","Red Carpet","Custom Branding"].map(item => <label key={item}><input type="checkbox" checked={form.inclusions.includes(item)} onChange={() => toggleInclusion(item)}/>{item}</label>)}</div>
        <div className="ss-custom-service-add"><input value={customService} onChange={e => setCustomService(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustomService(); } }} placeholder="Other service (e.g. Chokhat, SMD Screen, special setup)"/><button type="button" className="secondary-button" onClick={addCustomService} disabled={!customService.trim()}>＋ Add Service</button></div>
        <label>Additional offer details</label><textarea rows="3" value={form.footer} onChange={e => update("footer", e.target.value)} placeholder="Booking open now..."/>
        <label>Terms (optional)</label><textarea rows="2" value={form.terms} onChange={e => update("terms", e.target.value)}/>
        <label className="ss-check-line"><input type="checkbox" checked={form.show_rates} onChange={e => update("show_rates", e.target.checked)}/> Show individual item rates (optional)</label>
        <div className="ss-studio-actions"><button className="gold-button" disabled={saving}>{saving ? "Saving..." : "Save Reusable Design"}</button><button type="button" className="secondary-button" onClick={exportPdf} disabled={exporting}>{exporting ? "Preparing..." : "Export Poster PDF"}</button></div>
        {message && <p className="form-message">{message}</p>}
      </form>
      <section className="ss-preview-wrap"><div className="ss-preview-toolbar"><b>Live Poster Preview</b><span>Luxury Gold Edition</span></div>
        <article id="ss-menu-package-poster" className={`ss-package-poster theme-${form.theme || "gold"}`} style={designTheme ? { backgroundColor: designTheme.background, backgroundImage: designTheme.backgroundImageUrl ? `linear-gradient(rgba(255,255,255,.72),rgba(255,255,255,.72)),url("${designTheme.backgroundImageUrl}")` : undefined, backgroundSize: "cover", backgroundPosition: "center", color: designTheme.foreground } : undefined}>
          <div className="ss-poster-frame" style={designTheme ? { backgroundColor: designTheme.background, backgroundImage: designTheme.backgroundImageUrl ? `linear-gradient(rgba(255,255,255,.72),rgba(255,255,255,.72)),url("${designTheme.backgroundImageUrl}")` : undefined, backgroundSize: "cover", backgroundPosition: "center", color: designTheme.foreground } : undefined}>
            <div className="ss-poster-brand">{businessProfile.logo_url || form.logo_url ? <img className="ss-poster-logo-clean" src={businessProfile.logo_url || form.logo_url} alt="Shareef Sons logo"/> : <div className="ss-poster-monogram">SS</div>}<div><b style={designTheme ? { color: designTheme.headingColor } : undefined}>{businessProfile.business_name || "SHAREEF SONS"}</b><small style={designTheme ? { color: designTheme.bodyTextColor } : undefined}>EVENTS ORGANIZER</small></div></div>
            <div className="ss-poster-rule"/>
            <div className="ss-poster-ribbon" style={designTheme ? { borderColor: designTheme.headingColor, color: designTheme.headingColor } : undefined}>{form.badge || "SPECIAL OFFER"}</div>
            <h1 style={designTheme ? { color: designTheme.headingColor } : undefined}>{form.headline || form.name}</h1><p className="ss-poster-subtitle" style={designTheme ? { color: designTheme.bodyTextColor } : undefined}>{form.subheadline}</p>
            {(form.per_head_price || form.package_price) && <div className="ss-poster-price">{form.per_head_price ? <><strong>{money(form.per_head_price)}</strong><span>PER HEAD</span></> : <><strong>{money(form.package_price)}</strong><span>COMPLETE PACKAGE</span></>}</div>}
            {form.minimum_guests && <div className="ss-poster-minimum">MINIMUM {Number(form.minimum_guests).toLocaleString("en-PK")} GUESTS</div>}
            <div className="ss-poster-menu">{form.menu_sections.filter(s => s.items.some(i => i.name.trim())).map(section => <section key={section.id}><h3 style={designTheme ? { color: designTheme.headingColor } : undefined}>{section.title}</h3><div className="ss-poster-menu-items">{section.items.filter(i => i.name.trim()).map(item => <div key={item.id}><b>{item.name}</b>{item.detail && <small>{item.detail}</small>}</div>)}</div></section>)}</div>
            {form.inclusions.length > 0 && <div className="ss-poster-inclusions"><h3 style={designTheme ? { color: designTheme.headingColor } : undefined}>PACKAGE INCLUDES</h3><div>{form.inclusions.map(item => <span key={item}>✦ {item}</span>)}</div></div>}
            {form.footer && <p className="ss-poster-footer" style={designTheme ? { color: designTheme.headingColor, textAlign: designTheme.footerPosition === "center" ? "center" : "left" } : undefined}>{form.footer}</p>}
            <div className="ss-poster-contact" style={designTheme ? { color: designTheme.bodyTextColor } : undefined}>{businessProfile.phone || "0311-7400125"}　|　{businessProfile.whatsapp_number || "0306-7095007"}</div>
            <small className="ss-poster-terms" style={designTheme ? { color: designTheme.bodyTextColor } : undefined}>{form.terms}</small>
          </div>
        </article>
      </section>
    </div> : <>
      <section className="ss-studio-intro"><div><h3>Your saved design library</h3><p>Reusable package posters. No customer name, date or venue fields. Add prices only when needed.</p></div><button className="gold-button" onClick={newTemplate}>＋ Create New Design</button></section>
      {message && <p className="form-message">{message}</p>}
      <section className="ss-template-list"><div className="ss-list-title"><h3>Saved Templates</h3><span>{templates.length} designs</span></div>
        {loading ? <div className="empty-card">Loading designs...</div> : templates.length === 0 ? <div className="empty-card">No saved designs yet. Create your first package poster.</div> : templates.map(row => <div className="ss-template-row" key={row.id}><div><b>{row.name}</b><span>{row.template_data?.package_type || "Package"} · {row.template_data?.headline || "Reusable design"} · Updated {new Date(row.updated_at).toLocaleDateString("en-PK")}</span></div><div className="ss-template-row-actions"><button className="secondary-button" onClick={() => editTemplate(row)}>Open / Customize</button><button className="mini-danger" onClick={() => deleteTemplate(row)}>Delete</button></div></div>)}
      </section>
    </>}
  </main>;
}
