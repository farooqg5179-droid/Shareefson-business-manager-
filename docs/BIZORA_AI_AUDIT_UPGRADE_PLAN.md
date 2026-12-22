# Bizora AI Complete Audit and Upgrade Plan

Date: 2026-12-21
Scope: Complete AI upgrade, with approval required before every write or external action.

## Existing implementation confirmed

- Frontend: `src/features/ai-automation/AICommandCenter.jsx`
- Frontend service: `src/features/ai-automation/aiAutomationService.js`
- Request types: `src/features/ai-automation/types.js`
- Edge Function: `supabase/functions/ai-automation-v2/index.ts`
- Active production Edge Function: `ai-automation-v2`, version 30, JWT verification enabled.
- AI provider: Groq chat completions; voice transcription uses Whisper.
- Supported intent actions: customer/booking search, booking/invoice/quotation creation, invoice/quotation preparation, daily briefing, follow-up, financial analysis, smart notification and WhatsApp message preparation.
- Data context includes customers, bookings, invoices, quotations, payments, expenses, menu pricing and menu templates.
- Write actions are staged in `ss_ai_automation_logs` as `awaiting_confirmation`; confirmation checks user ownership and atomically claims the log before execution.
- Database policies inspected for AI logs and core business tables are user-scoped. Invoice items are protected through their parent invoice ownership.

## Audit findings

### Strengths
1. Edge Function requires a valid user session and resolves the user before loading or writing business data.
2. Core business queries are filtered by the authenticated user ID.
3. Approval is enforced server-side for the existing write-action allowlist.
4. Confirmation logs are claimed with a conditional status update to reduce duplicate execution.
5. Booking, invoice and quotation creation include basic field and amount validation.
6. Voice transcription and multilingual command handling are already present.

### Risks and gaps to address
1. AI conversation history is stored in browser localStorage under one shared key. On a shared device, separate logins can see the previous account's chat history. First implementation fix: scope local history by authenticated user.
2. Context-loading queries currently convert query failures into empty arrays. This can cause incomplete results to look like valid zero/empty data. Add explicit query error handling and a visible partial-data state.
3. Booking context is ordered oldest-first with a fixed 100-row limit. Recent and upcoming records can be omitted as history grows. Add intent-aware date ranges and paginated search, with historical records loaded only when explicitly requested.
4. Financial analysis currently aggregates invoice totals and payment totals independently. These can overlap and must not be added together as if they were separate revenue. Introduce reconciled ledger definitions and explicit reporting periods before presenting profit.
5. Search and briefing outputs need clearer date windows, sorting, pagination and Pakistan timezone consistency.
6. WhatsApp, follow-up and notification actions currently return prepared-only results in the AI executor. Delivery must remain marked pending until the corresponding provider confirms it.
7. AI logs need robust lifecycle states, failure details, approval expiry, cancellation and an approval history UI.
8. The frontend chat history is local-only, has no explicit per-user separation, and should provide clear/reset controls scoped to the current account.
9. Add action allowlist validation, parameter schema validation, amount/date bounds, idempotency keys and auditable approval snapshots before expanding write capabilities.
10. Add automated tests for cross-account access, duplicate approvals, invalid amounts, timezone boundaries, old/future booking searches, partial query failures and WhatsApp delivery states.

## Upgrade phases

### Phase 1: Trust, safety and correctness
- Per-user conversation history isolation.
- Fail closed when required data queries fail; return partial-data warnings only where safe.
- Intent-aware booking search with explicit historical search.
- Strong approval records, expiry/cancel/retry lifecycle and idempotency.
- Strict validation of every proposed action and its parameters.

### Phase 2: Business command center
- Unified search across customers, bookings, invoices, quotations and payments.
- Booking operations and calendar-aware daily briefing.
- Invoice/quotation draft builder with approval before saving.
- Approval inbox, recent actions and automation history.

### Phase 3: Accountant and intelligence
- Reconciled income/expense reporting by selected period.
- Receivables, payables, booking profitability and cash flow.
- Customer history and follow-up recommendations.
- Forecasts clearly labelled as estimates, never as actual ledger values.

### Phase 4: WhatsApp and reminders
- Prepare message -> preview -> explicit approval -> provider send -> delivery receipt.
- Template/category/budget checks and duplicate-send protection.
- Scheduled reminders with retry, failure and cancellation states.
- Never label a prepared message as sent.

### Phase 5: Voice and advanced assistance
- Voice commands with transcript preview for risky actions.
- Urdu/Roman Urdu/English responses and optional spoken summaries.
- Better conversation continuity while keeping account history isolated.
- Business insights, document assistance and configurable AI preferences.

## Permission policy

Default mode is **Approval Required**. Read-only search and analysis may run immediately. Every create, update, delete, send, schedule, financial mutation or external side effect must be previewed and explicitly approved by the signed-in user. No trust/auto-execute mode is enabled.

## Data protection rules

- Preserve the existing Supabase project, tables, records, storage buckets and unrelated applications.
- Do not run destructive schema changes.
- Keep the existing PR draft and work on its feature branch.
- Do not merge to main or deploy modified Edge Functions to production without a separate explicit approval.
- Treat provider delivery as unconfirmed until a delivery receipt is observed.
