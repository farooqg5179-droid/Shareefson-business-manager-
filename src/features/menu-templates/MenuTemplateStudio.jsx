import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import "./menuTemplateStudio.css";

const blankLine = () => ({ id: crypto.randomUUID(), description: "", category: "Food", quantity: 1, rate: 0, unit: "item" });
const emptyForm = () => ({
  name: "New Menu Template", customer_name: "", event_type: "Wedding", event_date: "",
  event_time: "", venue: "", guests: 100, package_name: "", items: [blankLine()],
  discount: 0, advance: 0, notes: "", terms: "Final menu and arrangements are subject to confirmation."
});
const money = n => "Rs. " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 0 });
const safeItems = items => Array.isArray(items) && items.length ? items.map(x => ({ ...blankLine(), ...x, id: x.id || crypto.randomUUID() })) : [blankLine()];

export default function MenuTemplateStudio({ businessProfile = {}, session }) {
  const [templates, setTemplates] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [form, setForm] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [exporting, setExporting] = useState(false);

  const userId = session?.user?.id;
  const load = useCallback(async () => {
    if (!userId) { setLoading(false); setMessage("Please sign in again."); return; }
    setLoading(true);
    const [t, m] = await Promise.all([
      supabase.from("ss_menu_templates").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
      supabase.from("ss_menu_pricing").select("*").eq("user_id", userId).eq("is_active", true).order("category").order("item_name")
    ]);
    if (t.error) setMessage(t.error.message); else setTemplates(t.data || []);
    if (!m.error) setMenuItems(m.data || []);
    setLoading(false);
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  const totals = useMemo(() => {
    const subtotal = (form?.items || []).reduce((sum, x) => sum + Math.max(0, Number(x.quantity) || 0) * Math.max(0, Number(x.rate) || 0), 0);
    const discount = Math.min(Math.max(0, Number(form?.discount) || 0), subtotal);
    const total = subtotal - discount;
    const advance = Math.min(Math.max(0, Number(form?.advance) || 0), total);
    return { subtotal, discount, total, advance, balance: total - advance };
  }, [form]);

  function update(key, value) { setForm(old => ({ ...old, [key]: value })); }
  function updateLine(index, key, value) {
    setForm(old => ({ ...old, items: old.items.map((x, i) => i === index ? { ...x, [key]: value } : x) }));
  }
  function newTemplate() { setEditingId(null); setForm(emptyForm()); setMessage(""); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function editTemplate(row) {
    const data = row.template_data || {};
    setEditingId(row.id);
    setForm({ ...emptyForm(), ...data, name: row.name || data.name, items: safeItems(data.items) });
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function addFromMenu(item) {
    setForm(old => ({ ...old, items: [...old.items.filter(x => x.description.trim()), { ...blankLine(), description: item.item_name, category: item.category || "Food", rate: Number(item.price_per_unit || 0), unit: item.price_unit || "item" }] }));
  }
  async function saveTemplate(e) {
    e.preventDefault();
    if (!userId) return setMessage("Please sign in again.");
    if (!form.name.trim()) return setMessage("Template name is required.");
    if (!form.items.some(x => x.description.trim())) return setMessage("Add at least one menu item or service.");
    setSaving(true); setMessage("");
    const payload = { user_id: userId, name: form.name.trim(), template_data: { ...form, items: form.items.filter(x => x.description.trim()), calculated: totals }, updated_at: new Date().toISOString() };
    const query = editingId
      ? supabase.from("ss_menu_templates").update(payload).eq("id", editingId).eq("user_id", userId)
      : supabase.from("ss_menu_templates").insert(payload);
    const { error } = await query;
    setSaving(false);
    if (error) return setMessage("Save failed: " + error.message);
    setMessage("Template saved successfully.");
    setForm(null); setEditingId(null); await load();
  }
  async function deleteTemplate(row) {
    if (!window.confirm("Delete this saved template?")) return;
    const { error } = await supabase.from("ss_menu_templates").delete().eq("id", row.id).eq("user_id", userId);
    if (error) setMessage(error.message); else { setMessage("Template deleted."); await load(); }
  }
  async function exportPdf() {
    const node = document.getElementById("ss-menu-order-preview");
    if (!node) return;
    setExporting(true);
    try {
      await Promise.all(Array.from(node.querySelectorAll("img")).map(img => img.complete ? Promise.resolve() : new Promise(resolve => { img.onload = resolve; img.onerror = resolve; })));
      const canvas = await html2canvas(node, { scale: 2, backgroundColor: "#ffffff", useCORS: true, allowTaint: false });
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = 210, pageHeight = 297, margin = 8;
      const width = pageWidth - margin * 2;
      const height = canvas.height * width / canvas.width;
      let remaining = height, position = margin;
      const img = canvas.toDataURL("image/png");
      pdf.addImage(img, "PNG", margin, position, width, height);
      remaining -= pageHeight - margin * 2;
      while (remaining > 0) { pdf.addPage(); position = margin - (height - remaining); pdf.addImage(img, "PNG", margin, position, width, height); remaining -= pageHeight - margin * 2; }
      const filename = (form.name || "shareef-sons-menu").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".pdf";
      pdf.save(filename);
    } catch (error) { setMessage(error?.message || "PDF export failed."); }
    finally { setExporting(false); }
  }

  return <main className="dashboard ss-template-studio">
    <header className="ss-template-head">
      <div><p className="ss-eyebrow">SHAREEF SONS EVENTS ORGANIZER</p><h2>Menu & Order Template Studio</h2><span>Create branded menus, package details and customer order summaries.</span></div>
      <button type="button" className="secondary-button" onClick={load}>Refresh</button>
    </header>

    {form ? <div className="ss-studio-layout">
      <form className="form-card ss-studio-form" onSubmit={saveTemplate}>
        <div className="ss-form-title"><h3>{editingId ? "Edit Template" : "Create Template"}</h3><button type="button" className="secondary-button" onClick={() => { setForm(null); setEditingId(null); }}>Close</button></div>
        <label>Template name</label><input value={form.name} onChange={e => update("name", e.target.value)} required placeholder="Wedding Menu - 100 Guests"/>
        <h4>Customer & Event Details</h4>
        <label>Customer name</label><input value={form.customer_name} onChange={e => update("customer_name", e.target.value)} placeholder="Customer name"/>
        <div className="ss-two-col"><div><label>Event type</label><select value={form.event_type} onChange={e => update("event_type", e.target.value)}>{["Wedding","Mehndi","Walima","Barat","Birthday","Corporate","Dawat","Other"].map(x => <option key={x}>{x}</option>)}</select></div><div><label>Guests</label><input type="number" min="1" value={form.guests} onChange={e => update("guests", e.target.value)}/></div></div>
        <div className="ss-two-col"><div><label>Event date</label><input type="date" value={form.event_date} onChange={e => update("event_date", e.target.value)}/></div><div><label>Event time</label><input type="time" value={form.event_time} onChange={e => update("event_time", e.target.value)}/></div></div>
        <label>Venue</label><input value={form.venue} onChange={e => update("venue", e.target.value)} placeholder="Venue / location"/>
        <label>Package name</label><input value={form.package_name} onChange={e => update("package_name", e.target.value)} placeholder="Standard / Premium / Custom"/>

        <div className="ss-line-heading"><h4>Menu Details & Services</h4><button type="button" className="secondary-button" onClick={() => update("items", [...form.items, blankLine()])}>＋ Add row</button></div>
        {menuItems.length > 0 && <div className="ss-menu-shortcuts"><span>Add saved pricing item:</span>{menuItems.slice(0, 12).map(item => <button type="button" key={item.id} onClick={() => addFromMenu(item)}>{item.item_name}</button>)}</div>}
        {form.items.map((item, index) => <div className="ss-item-editor" key={item.id || index}>
          <div className="ss-item-editor-head"><b>Item {index + 1}</b><button type="button" className="mini-danger" onClick={() => update("items", form.items.filter((_, i) => i !== index))}>Remove</button></div>
          <label>Menu item / service</label><input value={item.description} onChange={e => updateLine(index, "description", e.target.value)} placeholder="Chicken Qorma, Pulao, Stage, Tent, Waiters..."/>
          <div className="ss-three-col"><div><label>Category</label><select value={item.category} onChange={e => updateLine(index, "category", e.target.value)}>{["Food","Drink","Dessert","Stage","Tent","Lighting","Decoration","Sitting","Staff","Other"].map(x => <option key={x}>{x}</option>)}</select></div><div><label>Qty</label><input type="number" min="0" step="0.01" value={item.quantity} onChange={e => updateLine(index, "quantity", e.target.value)}/></div><div><label>Rate (Rs.)</label><input type="number" min="0" value={item.rate} onChange={e => updateLine(index, "rate", e.target.value)}/></div></div>
          <div className="ss-item-total">Line total: <b>{money(Number(item.quantity) * Number(item.rate))}</b></div>
        </div>)}
        <h4>Order Summary</h4>
        <div className="ss-two-col"><div><label>Discount (Rs.)</label><input type="number" min="0" value={form.discount} onChange={e => update("discount", e.target.value)}/></div><div><label>Advance (Rs.)</label><input type="number" min="0" value={form.advance} onChange={e => update("advance", e.target.value)}/></div></div>
        <label>Order notes / inclusions</label><textarea rows="3" value={form.notes} onChange={e => update("notes", e.target.value)} placeholder="Tent, lighting, stage, waiters, cold drinks, water bottles..."/>
        <label>Terms & conditions</label><textarea rows="3" value={form.terms} onChange={e => update("terms", e.target.value)}/>
        <div className="ss-live-totals"><div><span>Subtotal</span><b>{money(totals.subtotal)}</b></div><div><span>Discount</span><b>{money(totals.discount)}</b></div><div className="ss-grand-total"><span>Grand Total</span><b>{money(totals.total)}</b></div><div><span>Advance</span><b>{money(totals.advance)}</b></div><div><span>Balance Due</span><b>{money(totals.balance)}</b></div></div>
        {message && <p className="form-message">{message}</p>}
        <div className="ss-studio-actions"><button className="gold-button" disabled={saving}>{saving ? "Saving..." : "Save Template"}</button><button type="button" className="secondary-button" onClick={exportPdf} disabled={exporting}>{exporting ? "Preparing PDF..." : "Export PDF"}</button></div>
      </form>

      <section className="ss-preview-wrap">
        <div className="ss-preview-toolbar"><b>Live Preview</b><span>Gold • White • Black</span></div>
        <article id="ss-menu-order-preview" className="ss-menu-preview">
          <div className="ss-preview-brand">
            {businessProfile.logo_url && <img src={businessProfile.logo_url} alt="Shareef Sons logo"/>}
            <div><div className="ss-preview-brand-name">{businessProfile.business_name || "SHAREEF SONS EVENTS ORGANIZER"}</div><small>{businessProfile.address || "Mansoorah, 66 Feet Road, Chowki Bazar, Faisalabad"}</small><small>{[businessProfile.phone, businessProfile.whatsapp_number].filter(Boolean).join("  |  ")}</small></div>
          </div>
          <div className="ss-preview-title"><span>EVENT MENU & ORDER</span><h2>{form.package_name || form.name || "Custom Menu"}</h2><p>{form.event_type} {form.guests ? "· " + form.guests + " Guests" : ""}</p></div>
          <div className="ss-preview-customer"><div><small>PREPARED FOR</small><b>{form.customer_name || "Customer Name"}</b></div><div><small>EVENT DETAILS</small><b>{form.event_date || "Date TBC"} {form.event_time || ""}</b><span>{form.venue || "Venue TBC"}</span></div></div>
          <table><thead><tr><th>MENU / SERVICE</th><th>CATEGORY</th><th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody>{form.items.filter(x => x.description.trim()).map((x, i) => <tr key={x.id || i}><td>{x.description}</td><td>{x.category}</td><td>{x.quantity}</td><td>{money(x.rate)}</td><td>{money(Number(x.quantity) * Number(x.rate))}</td></tr>)}</tbody></table>
          <div className="ss-preview-bottom"><div className="ss-preview-notes"><b>Order Inclusions / Notes</b><p>{form.notes || "—"}</p><b>Terms & Conditions</b><p>{form.terms || "—"}</p></div><div className="ss-preview-summary"><div><span>Subtotal</span><b>{money(totals.subtotal)}</b></div><div><span>Discount</span><b>{money(totals.discount)}</b></div><div className="ss-preview-grand"><span>Total</span><b>{money(totals.total)}</b></div><div><span>Advance</span><b>{money(totals.advance)}</b></div><div><span>Balance Due</span><b>{money(totals.balance)}</b></div></div></div>
          <footer>Thank you for choosing Shareef Sons Events Organizer</footer>
        </article>
      </section>
    </div> : <>
      <section className="ss-studio-intro"><div><h3>Branded menu & order documents</h3><p>Create once, save your design as a reusable template, then customize it for each customer and event.</p></div><button className="gold-button" onClick={newTemplate}>＋ Create New Template</button></section>
      {message && <p className="form-message">{message}</p>}
      <section className="ss-template-list"><div className="ss-list-title"><h3>Saved Templates</h3><span>{templates.length} templates</span></div>
        {loading ? <div className="empty-card">Loading templates...</div> : templates.length === 0 ? <div className="empty-card">No templates yet. Create your first menu and order template.</div> : templates.map(row => <div className="ss-template-row" key={row.id}><div><b>{row.name}</b><span>{row.template_data?.event_type || "Event"} · {row.template_data?.guests || "—"} guests · Updated {new Date(row.updated_at).toLocaleDateString("en-PK")}</span></div><div className="ss-template-row-actions"><button className="secondary-button" onClick={() => editTemplate(row)}>Customize</button><button className="mini-danger" onClick={() => deleteTemplate(row)}>Delete</button></div></div>)}
      </section>
    </>}
  </main>;
}
