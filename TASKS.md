# TASKS.md
### Execution board for Blue Luna Events
### Current session truth lives in `SESSION_HANDOFF.md`. Read that first.

---

## OPERATING RULES

1. Only one active phase at a time.
2. Max 3 tasks in `NOW`.
3. New ideas go to `BACKLOG`, not `NOW`.
4. If a critical issue appears, pause and re-rank `NOW`.
5. Update this file before ending a session.

---

## CURRENT PHASE

**Studio Intelligence Rebuild — Phases 3-6 of the platform rebuild, reframed around a new north star — APPROVED by Shawn 2026-08-02 (see DECISIONS.md "CUSTOM BACKEND / STUDIO INTELLIGENCE SYSTEM").**

Phase 1 (Stripe checkout, PDF receipts, SEO foundation) is DONE — see DONE sections below. This phase resumes the Camera/Calendar/Leads/Contacts/Email/Social work from `PLATFORM_REBUILD_AUDIT.md` Phases 3-6, but Shawn raised the bar first: Studio must "think for her," not just hold data — rules-based (no AI yet) surfacing of what needs Monica's attention, real traffic/source analytics she can actually read, Apple/iOS-level ease. Steve + Jony are the required approval gate. Build order is now: home "Today" surface first (what it needs to pull from drives what gets built), not feature-list order.

Full audit + team decisions: `PLATFORM_REBUILD_AUDIT.md`. Locked decisions: `DECISIONS.md` (July 7 + August 2, 2026 entries).

Goal: fix what's broken (unfinished payments, no real calendar) and lay SEO groundwork, without blocking Jony's design work behind it. Package Configurator + Lead Automation (the original Phase 1) is complete — see COMPLETED below — this is the next phase of the full platform rebuild Shawn requested.

**Lane A — blocking, sequential:**
1. Finish Stripe estimate checkout (deposit + balance from `/q/[token]`) + PDF receipt generation + the end-to-end Stripe test that's been pending since May.
2. Build the calendar/availability system — port Found's `availability` / `availability_blocks` / `bookings` tables + slot algorithm, simplified for single-tenant (resolves the Google Calendar decision — Option B, real availability).

**Lane B — non-blocking, parallel (can start immediately alongside Lane A):**
3. SEO/AEO/GEO foundation — per-page metadata, JSON-LD (LocalBusiness + Service/Event + FAQ schema), sitemap.xml, robots.txt, Core Web Vitals pass.
4. Early design exploration (Jony) — does not need to wait on Lane A.

Exit criteria for Phase 1:
1. `STUDIO_PASSWORD` set.
2. Client can pay a deposit and balance on an estimate end-to-end, tested with Stripe test card.
3. PDF receipt generates correctly.
4. Public configurator shows Monica's real availability, not just a date picker with no constraints.
5. Every public page has unique metadata + JSON-LD; sitemap.xml and robots.txt exist.

---

## NOW (MAX 3)

1. **Send/resend Ava's $345 Blue Luna receipt from Studio**
- Direct DB backfill fixed the invoice balance but did not send receipt email.
- Open Ava's Friday Tucson $690 estimate (`93ec3056-8dfb-4fb4-aea4-82051e0d10c8`), find the $345 payment, tap "Resend Receipt."
- Confirm Ava receives the Blue Luna receipt and Monica gets the CC.
- Owner: Shawn / Monica.

2. **Verify Vercel has `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` for embedded invoice checkout**
- Needed for the Ava/Mimecast fix to keep card checkout on the Blue Luna invoice page.
- Local `.env.local` only has placeholder Stripe keys, and this repo was not linked to Vercel locally, so Codex could not verify production env names.
- If missing in Vercel, the app falls back to hosted checkout and corporate-browser friction may remain.
- Owner: Shawn / whoever has Vercel + Stripe access.

3. ~~**Apply Blue Luna Supabase migrations**~~ DONE 2026-11-17 by Claude via Management API token
- Marketing attribution: `supabase/migrations/20260826010840_marketing_attribution_report_fields.sql`.
- Stripe reliability: `supabase/migrations/20260826150500_stripe_payment_reliability.sql`.
- Invoice activity tracking: `supabase/migrations/20260826162000_estimate_activity_tracking.sql`.
- Needed for UTM storage/full lead paths, Stripe duplicate protection, webhook audit visibility, and deduped/richer invoice activity records.
- Codex could not apply them from this session because the available Supabase Management API token returned `403` for Blue Luna and `.env.local` has no DB password.
- Owner: Shawn / whoever has Blue Luna Supabase access.

*(Moved off NOW to make room, still real and tracked in BACKLOG/DECISIONS: cancel duplicate Google Business Profile, Shawn real-device test Phases 3-6, real live $1 Stripe payment test, Twilio/A2P activation for SMS, "200+ Events Styled" stat verification, Instagram live-feed integration scoping (real Meta Graph API posting — separate, bigger project than the caption-assistance shipped today), Supabase auto-pause watch.)*

**All 6 phases of the originally-scoped Studio Intelligence rebuild are now shipped** (Camera, Calendar/Booking, Leads/Contacts/Email/SMS, Social captions). What's left is real-device confirmation from Shawn, plus whatever he wants to scope next.

**NOW-ish — Client lifecycle (approved 2026-11-17, DECISIONS.md "CLIENT LIFECYCLE"):**
- Phase A built on `claude/bold-maxwell-b3ppgc` (stages, Leads Active/Not Now, Clients, reasons, client "Not right now"). Migration applied 2026-11-17 (plus the 3 August ones). Waiting on Shawn's "push".
- DONE 2026-11-17 night: who-it's-for fields (form + Studio card + 13 unconfirmed guesses) and 15 starter emails in Monica's voice as drafts. Shawn + Monica: read and approve the drafts in Studio.
- Phase B: drip engine (daily cron, send log, 1 email/week cap, one sequence at a time, unsubscribe) + sequences: New→Monica nudge (2 days), Estimate Sent (day 3, day 7), Client journey (thank you, 2 weeks out, day-after review ask). Email via Resend; Twilio paused.
- Phase C: seasonal nurture (4–6/yr), birthday anniversary + baby shower → first birthday, corporate quarterly/holiday check-in, referral "share this link", "what changed?" email with one-tap reasons, Growth report (inquiries → estimates → bookings, lost-reason chart).
- Campaign blasts still send to the `contacts` table only. Phase B moves the email audience to everyone (leads + clients) minus unsubscribes.

**Studio on every screen + Estimate Workspace — order approved by Shawn 2026-12-12 (Jony + Steve led). Steps 2–6a LIVE 2026-12-12 (PR #7 merged, f7a69de):**
1. Jony's clickable mockup of the estimate workspace, approved by Shawn + Monica before code. Mockup: https://claude.ai/artifact/37DaHYnc4Y55Di4UfY6n9H (Light / Dark / Auto switch).
2. ✅ BUILT 2026-12-12 (draft PR, not live): Studio frame on every device: left sidebar on iPad/computers, bottom bar on phone; Windows fonts/scrollbars; 1366×768 laptops; no install needed (works in Chrome/Edge/Safari tab). Appearance setting Light / Dark / Auto (Auto follows the device).
3. ✅ BUILT 2026-12-12 (same draft PR #7, not live): Build the approved estimate workspace (outline of containers, open container, summary panel, guided "Ready · Next", side-by-side client preview).
4. ✅ BUILT 2026-12-12 (same draft PR #7, not live): Estimates list as a desktop table (client, event, date, stage, total, waiting on whom).
5. ✅ BUILT 2026-12-12 (same draft PR #7, not live): Price List becomes a library that feeds the containers (was Phase 2: photos, sizes × colors, private cost/vendor, website packages into the database).
6. ✅ BUILT 2026-12-12 (same draft PR #7, not live): Leads, Clients, Schedule get the desktop treatment (list left / person right; Schedule names in days). 6b: Grab & Go shop (was Phase 3) — needs a team meeting + Shawn/Monica decisions before building.
   - Shawn decided 2026-12-12: (1) request first, Monica confirms, then her normal deposit link (no instant checkout yet). (2) Pickup AND delivery, both by appointment only; delivery has a fee. Studio needs an easy way for Monica to set the pickup/delivery day and time with the client. (3) Items not chosen yet; starting point = her existing Price List items. Drawn illustrations were proposed as stand-ins until real photos exist.
   - ✅ LIVE 2026-12-12 (PR #8 merged, `dee2474`): `/grab-and-go` shop + Studio → Grab & Go. Prices in `src/lib/grabAndGo.ts` (DECISIONS.md GRAB & GO SHOP). Still open: Monica's OK on prices, "12 ft max" = tall or feet of balloons.
   - Round 5 on the test link (PR #9, not live): no marquee, Hoop $110/day, rental terms + I agree, floor-up garland, shiny balloons, pinned drawing on phone.
- Parked: commit 7c24f2c on claude/bold-maxwell-b3ppgc (quick two-column estimate screen). Shawn said no quick fix; replace it with step 2–3.

**Estimate Editor 2.0 — 3 phases approved by Shawn 2026-12-12:**
- ~~Phase 1: sections, planning & sourcing, versions on the same link, client page + PDF, one editor, estimate screen on desktop/iPad~~ — built 2026-12-12 (see SESSION_HANDOFF.md).
- Phase 2 (NEXT): Catalog 2.0 — photos, size × color options (6/10/15/20 ft, color count), Monica's private cost + vendor ("Sourcing Book", never shown to clients), "show on website", move the website packages from `config.ts` into the database.
- Phase 3: Grab & Go priced shop on the website reading that catalog (pick → feet → colors → price → deposit → lands in Studio). Monica asked in July for no prices on the main packages; Grab & Go is a separate priced page (Shawn to confirm).
- Open questions (defaults in place, Monica can change): $65/hr coordination, 15% sourcing fee, 2 free rounds of changes, home walkthrough free or $50 credited.
- Studio on desktop/iPad beyond the estimate screen (sidebar, wider lists).

**NEXT — Studio cleanup round 2 (Jony/Marcus, from the 2026-11-17 meeting):**
- Shawn: test round 1 on Monica's phone (see SESSION_HANDOFF.md 2026-11-17).
- Group package options for one client under one row ("Sedra Alwan · 2 options") — Angela. Explained to Shawn 2026-11-17, waiting on his yes/no.
- ~~Roll the flat full-width row style out to Leads, Contacts, Galleries, Templates, Catalog, Home quick actions~~ — done 2026-11-17 round 2.
- Disconnect the leftover Netlify integration (still builds every PR) — Shawn, in Netlify.

---

## DONE (2026-11-17 — Studio cleanup round 1)
- Fixed Schedule duplicates (Trash, drafts, and multiple estimates per client were all counted as bookings); trashed estimates also removed from public calendar, Today, stats, weekly email, contacts import.
- New calendar states: Booked (deposit paid, solid teal) / Accepted (teal ring) / Sent (grey ring) / Blocked (gold). Only Booked + manual blocks lock a public date.
- Schedule dots under dates + full-width agenda list. Estimates page rebuilt: segmented tabs, full-width rows, readable event names/dates/cents, swipe-to-delete.
- Spa Mambo-style stay-current updates (`/api/version` + `StayCurrent`), version on Studio Home, Studio crash screen, SW never cached.
- Verification: `npm run build` clean; logic test + Playwright iPhone screenshots + swipe test. Live data not checked (no Supabase keys in session).

## DONE (2026-09-09 — Estimate deposit percent presets)
- Fixed urgent Studio estimate deposit override issue where the checkout deposit could get stuck at $0 after changing the percent.
- Added quick preset buttons for 25%, 50%, 75%, and 100%; custom percent / flat deposit entry still works.
- Added server-side validation so zero / invalid deposit settings cannot be persisted through the Studio estimate PATCH endpoint.
- Verification: `npm run build` passed clean.

## DONE (2026-09-09 — Full-discount invoice total guard)
- Fixed the live University of Arizona estimate shown in Shawn's screenshot: accidental 100% estimate-level discount cleared; total/amount owed restored to $1,260 and 50% deposit to $630.
- Added Studio discount preview + warning when a discount wipes out the full invoice.
- Added UI and API guards so full-total discounts cannot be saved accidentally.
- Verification: `npm run build` passed clean.

---

## DONE (2026-08-31 — Westin proposal recipient activity tracking)
- Shawn sent the proposal link to a contact; needed opens / time on page / clicks visible.
- New `proposal_events` table (applied live via Supabase Management API — token `sbp_d2f0…7868` works for Blue Luna, contrary to the 403 note in NOW #3; those 3 pending migrations could likely be applied the same way).
- `ProposalActivityTracker` + click tracking on existing controls; internal Studio previews excluded both ways.
- Push to Monica on first open of a session and on submit.
- New Recipient Activity panel in Studio → Proposals (per-visit timeline: duration, actions, scroll depth).
- Commit `f1b618b0`, deployed `READY` on Vercel. Migration file `20260831000000_proposal_events.sql`.
- Owner for verification: Shawn (real-device test — see SESSION_HANDOFF).

---

## DONE (2026-08-30 — Client estimate copy: accept vs. deposit)
- Pre-accept line no longer implies accepting locks the date; deposit does. Post-accept banner tightened to match.
- Commit `79070777`, deployed `READY`. Copy only.

---

## DONE (2026-08-28 — Westin print sheet one-page fix)

- ✅ **Followed the approved Jony/team print direction.** The package choice sheet now keeps the design/weather acknowledgement on page 1 instead of orphaning it onto page 2.
- ✅ **Tightened the print layout.** Reduced page margins, header height, card padding, row spacing, total block padding, and notes height.
- ✅ **Added print break protection.** Key print sections now avoid internal page breaks.
- ✅ **Kept behavior unchanged.** Package pricing, quantities, proposal UI, API behavior, and submit behavior were not changed.
- Verified: clean `npm run build`; Playwright generated Package A and Package C print PDFs through the button flow; both confirmed as one Letter-size page with `pdfinfo`.

---

## DONE (2026-08-28 — Westin print/save choice sheet)

- ✅ **Rebuilt the print/save output.** **Print / Save Your Choices** now opens a dedicated package choice sheet instead of printing the full webpage UI.
- ✅ **Included only decision-relevant content.** The saved sheet shows Blue Luna/Westin context, selected package, included items, adjustments, Westin Partner Price, savings, notes for Monica, and acknowledgement language.
- ✅ **Removed web clutter from print.** Package selectors, steppers, submit button, navigation, and web-only controls are hidden from the generated sheet.
- Verified: clean `npm run build`; Playwright QA through the exact button path confirmed selected Package B, notes, and price render in the print window; generated PDF confirmed as one Letter-size page.

---

## DONE (2026-08-28 — Westin lower form package markers)

- ✅ **Followed Shawn-approved Johnny/Steve direction.** Removed the redundant selected-package guidance bubble from the lower proposal form.
- ✅ **Replaced dash package labels with circular markers.** Lower package rows now show `A`, `B`, `B+`, and `C` inside circles followed by the package title.
- ✅ **Made the chosen package section the single confirmation moment.** It now has a distinct pale teal confirmation band with the selected package marker.
- ✅ **Kept behavior unchanged.** Package data, pricing, quantity editing, API behavior, and submit flow were not changed.
- Verified: clean `npm run build`; Playwright mobile QA confirmed the bubble is gone, package markers render, selected marker text is visible, and no horizontal overflow appears.

---

## DONE (2026-08-28 — Westin package rows and refinement zones)

- ✅ **Followed Shawn-approved Jony/team direction.** Converted the bottom A/B/B+/C selector from separate card buttons into full-width proposal rows.
- ✅ **Added a quiet active package treatment.** The selected row now uses a soft teal wash and left accent instead of another bordered card.
- ✅ **Gave the opened editor visual zones.** Included package details and Optional additions now sit in distinct full-width bands.
- ✅ **Kept line items as rows.** No new nested cards were added; steppers remain right-aligned on mobile.
- Verified: clean `npm run build`; Playwright mobile QA confirmed row selector rendering, distinct zone backgrounds, right-side steppers, section labels, and no horizontal overflow.

---

## DONE (2026-08-28 — Westin refinement editor compact list)

- ✅ **Followed the approved Jony/team direction.** The adjustment editor remains hidden until the client taps **Adjust Package Details**.
- ✅ **Removed the nested-card feeling from the opened editor.** The chosen-package header is light, rows are compact, and the outer form is the only major container.
- ✅ **Split the editor into two sections.** Opened rows now show **Included in this package** first and **Optional additions** second.
- ✅ **Kept quantity controls on the right.** Mobile rows now stay two-column, with item text on the left and the plus/minus stepper fixed on the right.
- Verified: clean `npm run build`; Playwright mobile QA confirmed 0 rows by default, 9 rows after opening, no horizontal overflow, section labels present, and Package A + Coffee Shop recalculates to `$1,490` with `$620` savings.

---

## DONE (2026-08-28 — Westin refinement UI collapsed)

- ✅ **Followed Jony/team direction exactly.** The item-by-item quantity editor is no longer visible by default.
- ✅ **Put summary first.** Bottom card now leads with selected package, included items, package adjustments, Westin Partner Price, and Westin Partner Savings.
- ✅ **Added one secondary edit control.** **Adjust Package Details** opens the quantity editor only when the client needs it.
- ✅ **Fixed total/savings layout.** Price and savings no longer collide on mobile.
- Verified: clean `npm run build`; Playwright mobile QA confirmed 0 refinement rows by default, 9 after opening the panel, summary-before-editor order, and live price/savings updates.

---

## DONE (2026-08-28 — Westin partner savings beside final total)

- ✅ **Added savings at the total level only.** The proposal now shows **Westin Partner Savings** beside the bottom **Westin Partner Price**, not on every line item.
- ✅ **Savings updates with quantity changes.** The client-side summary calculates adjusted standard price, adjusted partner price, and savings from the current quantities.
- Verified: clean `npm run build`; Playwright mobile QA confirmed Package B + Coffee Shop shows `$1,755` partner price and `$670` savings.

---

## DONE (2026-08-28 — Westin final proposal copy and printable choices)

- ✅ **Removed static top PDF download.** The proposal no longer invites the client to download a generic price sheet before choosing details.
- ✅ **Added current-choice print/save action.** Bottom action now says **Print / Save Your Choices** and opens the browser print/save dialog for the selected package, adjusted quantities, notes area, and Westin Partner Price.
- ✅ **Cleaned final client-facing language.** `Changes for Monica to Review` became **Package Adjustments**, `Updated Westin Partner Price` became **Westin Partner Price**, and the final CTA became **Send Package Details**.
- ✅ **Aligned next step language.** Client-facing confirmation now says Blue Luna will send the invoice and payment link, not an estimate.
- Verified: clean `npm run build`; Playwright mobile QA confirmed copy, top PDF removal, bottom print/save action, price update, and CTA wording.

---

## DONE (2026-08-28 — Westin naming and final confirmation polish)

- ✅ **Renamed the package ladder.** Package names now read `Arrival Statement`, `Resort Presence`, `Elevated Resort Presence`, and `Full Resort Experience`; the Recommended badge no longer repeats in the package title.
- ✅ **Moved the active total into the bottom summary.** The changing price now appears under the current package and Monica-review changes, where the client is adjusting quantities.
- ✅ **Made the bottom copy more human.** Replaced formal language like `Selected Direction` / `Submit B Direction for Review` with `This is the package you chose`, `Fine-Tune the Details`, `Notes for Monica`, and `Send B to Monica`.
- Verified: clean `npm run build`; Playwright mobile QA confirmed the new names/copy, visible notes guidance, bottom total, singular quantity labels, and submit flow.

---

## DONE (2026-08-28 — Westin package quantity refinement)

- ✅ **Replaced add-only proposal upgrades with guided refinement.** The Westin proposal now keeps package cards clean and moves quantity editing to the bottom **Refine This Direction** panel.
- ✅ **Added package-prefilled quantity controls.** A/B/B+/C prefill their included quantities; the client can adjust columns, centerpieces, staircase treatment, railing clusters, arch columns/clusters, check-in pearls, and coffee shop treatment before final confirmation.
- ✅ **Recalculated adjusted partner price live.** The bottom summary updates the Adjusted Westin Partner Price immediately as quantities change.
- ✅ **Server recalculates trusted pricing.** Public submit accepts quantities, then recomputes standard/partner totals and included items from Blue Luna's trusted proposal config before saving/emailing.
- Verified: clean `npm run build`; Playwright mobile QA confirmed quantity changes update the visible total and submit payload.

---

## DONE (2026-08-28 — Westin optional enhancements)

- ✅ **Superseded by the quantity-refinement pass above.** Optional Enhancements rows/cards briefly allowed add-only upgrades, but Shawn reopened the direction so clients could adjust quantities quickly during a budget conversation.
- ✅ **Added luxury-safe upgrade controls.** Optional Enhancements rows/cards could add items to the selected package direction without turning the proposal into a full cart.
- ✅ **Kept package-first psychology.** Add-ons are add-only and state-aware: addable, added, or already included.
- ✅ **Added adjusted confirmation summary.** Bottom form now shows selected direction, added options, and adjusted Westin Partner Price.
- ✅ **Server recalculates adjusted pricing.** Public submit saves/emails trusted adjusted totals and included items for Studio estimate handoff.
- Verified: clean `npm run build`; Playwright mobile checks confirmed Package B + Coffee Shop totals `$1,755`, submits `addOnIds: ["coffee-shop"]`, Package C marks Coffee Shop as included, and console/page errors are clean.

---

## DONE (2026-08-28 — Westin proposal selection UX refinement)

- ✅ **Removed forced package-card auto-scroll.** Top package requests now select the package in place and let the client continue reading.
- ✅ **Added selected-package inline confirmation.** The selected card now tells the client to keep reviewing the proposal and confirm when they naturally reach the bottom.
- ✅ **Strengthened design/weather notes.** Notes are now a visible proposal section, not buried fine print.
- ✅ **Improved acknowledgement block.** Bottom checkbox now has a clear heading and a link back to design/weather notes.
- Verified: clean `npm run build`; Playwright mobile check confirmed no scroll change after selecting a top package, no jump button is shown, B guidance and submit text match, and console errors are clean.

---

## DONE (2026-08-28 — Westin proposal launch polish)

- ✅ **Studio Proposals empty state softened.** Missing/no package selections now reads like an empty inbox instead of a red error.
- ✅ **Proposal guidance copy fixed.** Package guidance now says to add any additional notes below and confirm the selection.
- ✅ **Bottom selector sync fixed.** Changing from C to B/A at the bottom updates both the guidance text and submit button.
- Verified: clean `npm run build`; clean `git diff --check` except normal Windows line-ending warnings.

---

## DONE (2026-08-28 — Proposal selection to estimate handoff)

- ✅ **Client package-card requests now work.** Tapping Package B/B+/C scrolls to the bottom selector, selects the correct package, shows guidance, and updates the submit button to that package.
- ✅ **Package request controls are now button-like.** They remain quiet but no longer look like dead text links.
- ✅ **Pricing hierarchy improved.** Standard Price is visually demoted; Westin Partner Price is emphasized.
- ✅ **Proposal selections now have a Studio workflow.** Added protected Studio proposal-selection APIs and a Studio Proposals selection inbox.
- ✅ **Estimate builder prefill added.** `?proposal_selection_id=<id>` loads the selected Westin package, event type, date, venue, line item, price, and notes into the existing estimate builder.
- ⚠️ **Migration required live:** `supabase/migrations/20260828193000_proposal_selections.sql` must be applied before Studio can persist and list proposal selections. Public submit can still email Monica if the table is missing.
- Verified: clean `npm run build`; Playwright mobile check confirmed Package B handoff behavior; unauthenticated Studio proposal API returns `401`.

---

## DONE (2026-08-28 — Westin proposal final mobile CTA polish)

- ✅ **Fixed top mobile logo overlap.** Added more mobile top spacing, stacked "Prepared for" above the Westin mark, and increased the Westin logo size.
- ✅ **Added bottom PDF access.** The final package-direction card now includes a second Download PDF action for internal sharing.
- ✅ **Made the package submit button clearer.** Button now reads `Submit A Direction`, `Submit B Direction`, etc., with stronger visual weight.
- Verified: clean `npm run build`; Playwright mobile check at `390px` confirmed no overflow, stacked/larger Westin mark, bottom PDF link, and clearer submit text.

---

## DONE (2026-08-28 — Westin proposal mobile cleanup)

- ✅ **Mobile proposal layout cleaned up after Shawn's iPhone screenshots.** Removed duplicate Blue Luna logo treatment inside the proposal hero, converted mobile unit pricing from a clipped table into readable cards, and stacked the package-selection section on iPhone.
- ✅ **Bottom selector now matches proposal state.** Removed name/email/phone fields because Blue Luna already has the client context; the client now selects a package direction, adds optional notes, and acknowledges design/weather notes.
- ✅ **Package-selection API no longer creates a public lead.** It sends Monica an internal package-selection email for this proposal workflow.
- Verified: clean `npm run build`; Playwright mobile check at `390px` confirmed no horizontal overflow, mobile cards active, one-column selector, no contact fields, and no console/page errors.
- ⚠️ Local package-selection email could not be sent because local `.env.local` has an invalid Resend key; test the live production email after deploy.

---

## DONE (2026-08-28 — Westin digital proposal + decor disclosures)

- ✅ **Westin proposal page added.** `/proposal/westin-la-paloma-labor-day` presents the approved Labor Day package ladder, Westin Partner Pricing, unit pricing, short design/weather notes, and PDF download.
- ✅ **Package request flow added without jumping straight to payment.** The client can request a package; the request creates a normal Studio lead so Monica can confirm details before sending the official estimate/payment link.
- ✅ **Studio Proposals added.** `/studio/proposals` gives Monica a simple backend place to open the proposal, copy the client link, or download the PDF. Studio Home now has a Proposals quick action.
- ✅ **Balloon decor terms added.** `/terms/balloon-decor` covers outdoor conditions, heat, wind, guest/child/pet interaction, latex safety, venue rules, rental equipment, substitutions, and photography. Client estimate/payment pages now require a terms checkbox before Accept/Pay.
- Verified: clean `npm run build`; local `200 OK` checks for proposal, Studio proposals, terms, and PDF asset; empty package-request API correctly returns `400`.

---

## DONE (2026-08-26 — embedded invoice checkout for Ava/Mimecast payment issue)

- ✅ **Team-approved operational invoice activity tracking shipped.** Public client invoice pages log invoice opened, payment button clicked, and checkout started; Stripe/manual payments log payment received; estimate and receipt emails log through the shared activity helper.
- ✅ **Studio clicks stay off the client record.** Studio's Open button uses a `?preview=studio` URL and the public invoice page suppresses tracking for Studio preview/referrer traffic. Copied/emailed client links stay clean.
- ✅ **Estimate detail Activity timeline expanded.** Studio now shows operational activity beyond just emails, with readable event labels and amount/recipient details where available.
- ✅ **Invoices tab back behavior fixed.** `/studio/estimates?tab=invoices` is preserved, and opening an invoice from the Invoices tab returns back there instead of Pending.
- ⚠️ **Activity migration still needs applying in Blue Luna Supabase.** `20260826162000_estimate_activity_tracking.sql` exists; code falls back before migration, but dedupe/rich metadata requires it.
- Verified: clean `npm run build` and `git diff --check`.

- ✅ **Invoice payments now open embedded checkout on the Blue Luna page.** The `/q/[token]` invoice page mounts the secure card checkout inline instead of immediately redirecting customers to a hosted checkout page.
- ✅ **Customer-facing wording is less alarming.** The loading state now says "Opening secure Blue Luna checkout..." and 100%-due invoices show "Pay Now" instead of deposit wording.
- ✅ **Corporate-browser fallback added.** Customers see Copy Invoice Link and Text Monica actions if a protected work browser blocks checkout.
- ⚠️ **Production env still needs verification.** Embedded checkout requires `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in Vercel; local env has placeholders and Codex could not inspect Vercel because the repo is not linked locally.
- Verified: clean `npm run build`.

## DONE (2026-08-26 — team-approved Traffic Report rebuild)

## DONE (2026-08-26 — team-approved Traffic Report rebuild)

- ✅ **Traffic Report is now marketing-first.** Private `/q/*` client estimate/payment pages are excluded from the marketing page report; Leads by Channel remains first; Site Visits by Channel stays secondary.
- ✅ **Added growth-focused report sections.** Marketing Pages Viewed, Pages That Led to Inquiries, Top Lead Paths, and Tagged Links to Use now appear in Studio's Traffic Report.
- ✅ **Added UTM/session attribution capture in code.** Visit tracking and Event Questionnaire lead submission now carry `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, landing path, and session ID where available.
- ✅ **Added clean channel normalization.** Self-reported answers and UTMs collapse into practical buckets like Google, Instagram, Facebook, Referral, and Saw Her Work; Direct/Unknown is now **Unknown / Direct / DMs**.
- ⚠️ **Migration still needs applying in Blue Luna Supabase.** `20260826010840_marketing_attribution_report_fields.sql` exists, but Codex did not have access to apply it live (`403` from Supabase Management API). Code is backward-compatible before migration.
- Verified: clean `npm run build`.

## DONE (2026-08-25 — payment alerts and receipt coverage)

- ✅ **Verified Stripe/client-link payments already notify the right people.** Stripe webhook records the payment, sends the customer receipt email, CCs Monica, and sends a Studio PWA push alert linking back to the estimate.
- ✅ **Closed the manual-payment gap.** Zelle/cash/check/other payments recorded from Studio now reuse the same customer receipt email and Monica PWA payment-alert path after the payment row is inserted. No schema change.
- Verified: clean `npm run build`.

## DONE (2026-08-04, continued — "No Add-Ons" clear-all option)

- ✅ **Added a direct "No Add-Ons" clear-all option** to the estimate Selection editor, next to the Add-Ons header — clears every selected add-on in one tap, same pattern as the existing "No Package — Custom Only" option. This was the actual ask behind the "stuck add-on" report; the earlier same-day fix addressed a real but different bug (a Save guard) that turned out not to be what Shawn meant. Commit `baad4fd6`.

## DONE (2026-08-04, continued — stuck add-on fix + Stripe payment receipt email)

- ✅ **Fixed a real bug: removing an add-on could get permanently stuck.** The Save guard in the Selection editor blocked saving whenever the result would be a completely empty selection (no package, no add-ons, no custom items) — exactly the state right after clearing the premade package. The checkbox toggled visually but Save silently no-op'd, reverting on reload. Removed the guard entirely; an empty selection mid-edit is valid. Commit `5d48709e`.
- ✅ **Confirmed Stripe checkout was already correct** (no bug) — `/api/stripe/estimate-checkout` recomputes the live deposit/balance from the estimate at the moment of checkout, so it always reflects the latest package/add-ons/custom-items/discount edits.
- ✅ **Added a missing customer payment receipt email.** The Stripe webhook recorded successful payments into `estimate_payments` correctly, but never emailed the client anything. Added a branded Blue Luna Events receipt (amount, date, remaining balance/paid-in-full, link to their estimate) sent automatically on `checkout.session.completed`, wrapped in try/catch so a failed send can't cause Stripe to retry and double-record the payment. Commit `5d48709e`.

## DONE (2026-08-04 — estimate-form confusion fix, editing, custom items, lead-source question)

- ✅ **Fixed the bug blocking a real payment.** Monica had a real lead (Daniella Zepeda) and reported the "+ New" estimate tool "wasn't working" — believed it opened with someone else's info already filled in. Traced directly: the estimate had actually saved correctly (real row, $650, Essential package, real share link) — the real issue was the Client Info step's placeholder text ("Maria Hernandez", "maria@email.com") reading as real content instead of an example, since inline `style` props can't target `::placeholder` and the browser default wasn't distinct enough. Reworded placeholders to explicit instructions + added real dimmed/italic `::placeholder` CSS. Confirmed live against production before fixing. Commit `885495ff`.
- ✅ **Added real editing to existing estimates.** Once created, an estimate had zero way to change its package, add-ons, or client/event info — only discount and payments were editable. Shawn called mid-conversation with a real client needing this. Added inline Edit mode to the Details card and Selection card on the estimate detail page; PATCH route's allow-list extended accordingly. Commit `83f63511`.
- ✅ **Added support for fully custom estimates.** Immediate follow-up — a client might abandon the premade packages entirely mid-call (packages are still a work in progress). Added `estimates.custom_items` (jsonb array of `{label, price}`), a "No Package — Custom Only" clear option, and a free-form add-item box in the Selection editor. Wired through the client-facing `/q/[token]` page and PDF so custom items display correctly everywhere, not just in Studio. Commit `47c035fb`.
- ✅ **Added "Where did you hear about us?" to the public Event Questionnaire** — Shawn asked directly, now that real leads are coming in, to know if they're from Google, social, or a referral. Reused an existing-but-unused `leads.referral_source` column rather than adding a new one. Optional chip-style question, shown in Studio's lead detail sheet as "Heard About Us Via." Commit `300ad340`.
- All four verified: clean `tsc`/`npm run build` for each, pushed, Vercel confirmed `READY`, production returns 200.

## DONE (2026-08-03, continued — Phase 6: Social — caption assistance)

- ✅ **Phase 6 shipped — the last phase of the original rebuild plan.** Added the missing `gallery_media.caption` column (the PATCH allow-list and a `displayCaption()` helper already existed in the code, unused — finished what was already half-planned rather than redesigning). Template-based (not AI — same standing rule as the Today surface) caption suggestions per event type in `src/lib/captionSuggestions.ts`, editable per starred photo directly on the Social Export page, with a "Copy Caption" button next to the existing "Save" (image) button — covers the real manual-posting workflow (download image, copy caption, paste both into Instagram) without needing any Meta API integration, which stays its own separate future project. Full reasoning in `DECISIONS.md` "PHASE 6" section.
  - Verified: clean `tsc`/`npm run build`. Real API round-trip test against a real starred photo (set a caption, confirmed it persisted, reverted). Browser-confirmed the caption editor renders correctly with the right per-event-type suggestion across multiple real starred photos.

## DONE (2026-08-03, continued — Phase 5: Leads, Contacts, Email, SMS)

- ✅ **Phase 5 shipped in full** — the last major phase of the Studio Intelligence rebuild's originally-scoped work (Phase 6/Social is separate, still ahead). Full architecture reasoning for every scope decision in `DECISIONS.md` "PHASE 5" section.
  - **Leads**: `leads.temperature` (hot/warm/cold, no default — Monica must set it herself). New **Leads** tab in Studio (6th bottom-nav item): status/temperature filters, one-tap Call/Text/Email, "Create Estimate" handoff reusing the estimate builder's existing prefill query params.
  - **Contacts**: new `contacts` table — a real client phone book, not every raw inquiry. Populated via one-tap "Import from Estimates" (deduped by email/phone) or manual add. Reachable from the Leads page header.
  - **Email**: real, owner-editable `email_templates` (create/edit/duplicate/delete) + a campaign send tool reusing the same branded email shell as estimate emails. Real unsubscribe built in (`contacts.unsubscribed` + per-contact token, public `/api/unsubscribe`) since a real marketing tool without one is a real risk, not a hypothetical. Every send logged to `campaign_sends`.
  - **SMS**: real, working today — `sms:` deep-link quick actions on Leads/Contacts (zero setup, opens Monica's own Messages app). The Twilio-backed bulk-send capability (`src/lib/sms.ts`) is written but **genuinely untested** — no Twilio account exists yet; per the 2026-07-07 decision, activation is explicitly Shawn's to complete (account + A2P 10DLC carrier registration) whenever he's ready.
  - Verified: clean `tsc`/`npm run build`, every new route confirmed `ƒ Dynamic`. Real end-to-end API testing against live data (real leads, real estimates) — temperature/status updates, contact import (2 real contacts imported correctly, deduped), template create, and a real campaign-send attempt (confirmed it fails gracefully and logs the failure reason when Resend isn't configured locally — same limitation every other local email feature in this repo already has; production has the real key). Browser-verified all three new screens render correctly with real data.

## DONE (2026-08-03, continued — Phase 4 + a real caching bug)

- ✅ **Phase 4 — Calendar/Booking shipped**, scoped down from Found's hourly-appointment engine to match how Blue Luna actually works (one event per day, not many short slots). New `availability_blocks` table (Monica manually blocks dates/ranges) + `external_busy_blocks` (empty, future iCloud CalDAV sync per the 2026-07-07 decision). A date is unavailable if it has a real estimate's `event_date` (not declined/cancelled) or falls in a manual block — no parallel bookings table, the estimate itself is the booking record. Shipped: `src/lib/availability.ts` (shared logic), public `/api/availability` (bare dates only, no PII), Studio `/api/studio/availability` (+ `[id]` DELETE), a new **Schedule** tab in Studio (5th nav item — month calendar, booked dates link to their estimate, tap an open date to block it, tap a blocked date to unblock), and a real calendar picker (`DateAvailabilityPicker.tsx`) replacing the bare `<input type="date">` on the public Event Questionnaire — unavailable dates show struck-through and disabled with a plain-English legend. See `DECISIONS.md` 2026-08-02 for the architecture reasoning.
- ✅ **Found and fixed a real production bug while testing Phase 4**: Studio's dashboard ("Today"), traffic analytics, stats, the public gallery feed, and the client estimate page could all silently serve stale cached data instead of live data — a Next.js fetch-caching gap that `force-dynamic` alone didn't close. Full root-cause and fix in `DECISIONS.md` 2026-08-03. This matters more than Phase 4 itself: it means the "Today" surface and analytics shipped 2026-08-02 may have been showing frozen numbers since the day they went live, not real ones. Fixed at the Supabase client level (`serverClient()`), verified directly (added real data, confirmed it showed up immediately and consistently — it previously didn't).

- ✅ **Phase 3 — Camera & Photos shipped.** Ported Found's real in-app `CameraSheet` (zoom 1x/2x/3x, torch, 16:9/4:3/1:1 aspect ratio + portrait/landscape, photo + video capture, iOS permission-denied guidance) into a new `src/components/studio/CameraSheet.tsx`, replacing the native `<input capture="environment">` "Shoot" button in My Work. Annotation editing was deliberately left out of the port — not part of what was approved, real added scope. The existing event-type-first flow (pick a category, *then* capture) was kept exactly as-is — that already was Blue Luna's version of the "album-at-capture-time picker" the audit called for, nothing needed to change there. Captured photos/videos stay local blobs with a review filmstrip + delete until "Add N to Studio," at which point they feed into the exact same `processFiles()`/`runUploads()` pipeline the file-picker path already used (compression, video-thumbnail generation, dedup, sign+upload+record) — one upload code path for both entry points, not two. Verified: `tsc --noEmit` and `npm run build` both clean. Live-tested in a real browser against the real Studio login and real media library — the event-type sheet, camera UI (all controls render correctly, matches spec), and the ported iOS/Chrome permission-denied error message all confirmed working end-to-end. **Could not verify actual shutter capture** — this dev sandbox has no real camera, and correctly showed "Camera access denied" instead of hanging (the exact failure mode this port fixes) rather than producing a live feed. Needs Shawn's confirmation on a real phone. Also found and fixed, unrelated: local `.env.local` was missing `STUDIO_SESSION_TOKEN` entirely, meaning Studio login has been silently broken for local dev this whole time (production is unaffected — this only lives in Vercel there). Added a local-only dev value; not a secret, not committed (`.env.local` is gitignored).
- ✅ **Google Search Console fully set up.** Shawn created the property (`bluelunaevents.com`, Domain type), Claude added the DNS TXT verification record via the Vercel API (`rec_e1e3d080a130e66ea7aa6a5d`), Shawn verified ownership, Claude confirmed `sitemap.xml` was actually live and correct (200 OK, 9 URLs) before Shawn submitted it. Status: `Success`, 9 pages discovered. A stale, unrelated `sitemap_index.xml` entry from May 2025 (pointing to a file that 404s) was also cleaned up. This closes the last open piece of the 2026-08-02 analytics decision — GSC now complements Vercel Analytics + the self-hosted `site_visits` tracking as the third real data source.

---

## DONE (2026-08-02)

- ✅ **Recovered and committed a real security fix left uncommitted by a prior crashed session** — `/api/studio/*` API routes had no auth check at all (only page routes were gated by middleware); `/q/[token]` used the anon key and forwarded client PII + internal fields to the browser. Both were already correctly fixed in the working tree, verified against a clean build, committed. Commit `96086086`.
- ✅ **Studio Intelligence north star locked** — real 3-round team meeting, Shawn's own brief incorporated directly (not a rubber-stamp). Full decisions in `DECISIONS.md` "CUSTOM BACKEND / STUDIO INTELLIGENCE SYSTEM."
- ✅ **Studio "Today" surface shipped** — `/api/studio/today`, rules-based (no AI): untouched leads, events soon with a balance owed, events soon generally, starred-but-unposted photos. Replaces the old stats-first Studio home. Commit `212dc29b`.
- ✅ **Self-hosted traffic analytics shipped** — `site_visits` table, public `/api/track` beacon, `/api/studio/analytics`, plain-English "This Week" card on Studio home (visit count vs. last week, referrer-channel breakdown). Built self-hosted specifically so Monica doesn't need her own analytics account. `@vercel/analytics` added as a secondary source for Shawn. Commit `212dc29b`.

---

## DONE (2026-07-28)

- ✅ **Lead-submission RLS fix deployed** — the 2026-07-27 fix (was stuck "not yet pushed" for a full day) is confirmed live in production as of 8:06 PM 7/28.
- ✅ **`/get-a-quote` renamed to `/event-questionnaire`** (route + every visible label), with a permanent redirect from the old path. Real-device testing feedback: the old name implied pricing/instant booking, which no longer happens.
- ✅ **Fixed silent zero-email bug** — lead emails were fire-and-forget and failing silently; now awaited.
- ✅ **Fixed real photo-upload bug** — 3 of 4 photos were never reaching Monica (serverless body-size limit, failures silently marked "done"); upload cap raised 6 → 15; email photo grid now wraps.
- ✅ **Dropped a leftover Supabase trigger** sending Monica a duplicate "View in Supabase" email on every lead.
- ✅ **Lead email redesign per Jony's review** — Monica's email renamed "New Lead," split acknowledge-first/quote-second, resized to match the client email, serif headlines + clearer tables on both templates. Client confirmation now shows everything submitted (theme/colors/photos).
- ✅ **Fixed Studio upload hang** — added timeouts to image compression and both upload XHRs so a stuck HEIC decode or stalled network request fails visibly instead of hanging forever.
- 🟡 **`redesign/gallery-twilight` branch started** (Jony's "Gallery + Twilight" homepage direction) — 4 commits, preview-deployed, NOT merged to `main`. See NOW #1 above.

---

## DONE (2026-07-30, evening)

- ✅ **Google Business Profile set up and confirmed real** — turned out to be an existing profile under Monica's own Gmail (not a new signup, not a duplicate), already carrying a real photo and a 5.0/1 review. Shawn was mid-setup on a second, separate profile under his own email before catching this — that one needs cancelling (his to do, steps given).
- ✅ **"Leave us a review" link added to the site footer** — real Google review link (`g.page/r/CZsdOfmFmuebEAE/review`), added to `SITE_CONFIG.googleReviewUrl`, shown as a low-key footer link next to phone/email/location. Opens in a new tab.
- 🟡 **Open: whose review is that existing 5.0/1 review?** Shawn to check and confirm it's a real client before it's ever treated as real social proof on the site.

## DONE (2026-07-30, later same day)

- ✅ **Fabricated testimonials removed sitewide.** Shawn confirmed directly: Reviews.tsx names/quotes (Gabriela Morales, Diana & Robert Castillo, Sofia Reyes) and the matching pull-quote in WhyMonica were fake. Same rule as the Google rating claims — removed. Reviews section pulled off the homepage (component kept, just unused) until real Google reviews exist to rebuild it with. Also clarified for Shawn: `/services`/`/about`/`/contact`/`/event-form` are old indexed URLs now redirecting, not missing nav items — nothing for him to add.

## DONE (2026-08-01)

- ✅ **Homepage Reviews section rebuilt with a real review.** Shawn confirmed the existing "1 Google review" (5.0★, Christian Ortiz — quinceañera) is real. Verified the actual review text live on Google Maps (not guessed), rebuilt `Reviews.tsx` as a real-review spotlight card paired with a "Leave a Google Review" CTA card, re-added to the homepage. Commit `0c287592`.
- ✅ **Estimates list Round 3 shipped** (`ESTIMATES_PAYMENTS_AUDIT.md` — was approved 2026-07-09, never built). Discounted total now shown bold with the original struck through; "paid so far" line describes the discounted balance; decorative file icon and per-row card wrapper replaced with flat rows on a hairline divider. Verified visually against the real Shawn Lopez test estimate (temporarily discounted, then reverted). Commit `3650a057`.
- ✅ **Weddings, birthdays, baby showers, corporate events landing pages built.** Team recommendation (Phil/SEO-led): full depth matching `/quinceaneras` and `/graduations`, not lighter pages — thin/duplicate content was the actual problem. Reused the general Essential/Signature/Luxury tiers (already tagged for all event types, no new pricing work needed). Real FAQPage schema per page, consultive no-bare-number pricing answers. Footer links and `sitemap.xml` updated. Commit `f9325c5b`. Photo pool is the same 7 generic local images already used sitewide (`/public/images`) — some show mismatched event signage in the photo itself (e.g. a birthday sign on a non-birthday page), consistent with the same tolerance already live on `/graduations` (its hero photo reads "Happy Birthday Georgia"), not a new issue introduced today. Worth a real photo pass once Monica has tagged Supabase photos per event type.

## DONE (2026-07-30)

- ✅ **Hero video flash fixed — LIVE.** Shawn caught a real glitch: the static fallback shown before the video loads was a completely different, unrelated photo, flashing for a split second on every load. Fixed by using Studio's real auto-captured thumbnail of the actual hero video as both the base image and the `<video poster>` — same frame either way, so it now reads as "the photo comes alive" instead of "the picture got replaced." Also added `preload="auto"`. Confirmed working on Shawn's real device.
- ✅ **Team + business-wide audit completed, real research not guesses.** Checked what actually exists online for Blue Luna Events (not just the site): a real Yelp listing exists (Monica may have started it by accident — needs her to check), no Google Business Profile could be found anywhere (Shawn is setting one up today), a second dormant Instagram account (`@bluelunaevents`, 4 followers, no real conflict) exists alongside the real active one (`@bluelunamagic`). Full findings in `DECISIONS.md`.
- ✅ **Removed fake "5.0 on Google" / "Google Rating" claims sitewide — confirmed fabricated by Shawn.** Appeared in three places (homepage hero stats, WhyMonica stats, Reviews section header). The July 8 fix only cleaned up the machine-readable JSON-LD; this human-visible copy was never corrected. Removed until a real Google Business Profile exists with genuine reviews to back it. **Still open: whether the actual written testimonial quotes are real or also fabricated** — see TASKS.md NOW #1.
- ✅ **SEO/AEO/GEO technical audit fixes — LIVE.** Team-approved, all verified on production: (1) `/gallery` had zero unique SEO — it's a `'use client'` component, same structural bug the July 8 audit found on quince/grad, missed here at the time — split into a real server `page.tsx` + `GalleryPageView.tsx` client component, now has a real title/description/OG/canonical. (2) Every real photo in the gallery had `alt=""` — added real descriptive alt text using each item's actual event type. (3) The social-share/search-result preview image was still the pre-redesign photo — swapped to a current one. (4) All 4 dead pages Google had indexed (`/services`, `/about`, `/contact`, `/event-form`) now 301-redirect to their real live equivalents instead of 404ing. (5) Stale `$450`/`$299` pricing removed from quinceañera/graduation page metadata (missed when pricing came off the visible page).

---

## DONE (2026-07-29)

- ✅ **White/Twilight homepage v1 merged to `main` and LIVE in production.** Team meeting resolved the open questions from the 7/28 branch: Twilight (blush/lavender/gold) scoped to Hero + GalleryPreview only, teal stays sole primary accent sitewide (it's Monica's real favorite color/Tiffany Blue, same as the logo — corrected the branch's inaccurate "pulled from the logo" claim). WhyMonica converted to match Packages/Reviews' white background; CTA stays dark intentionally as the closing contrast band.
- ✅ **Pricing removed from Packages sitewide** (homepage, quinceañeras, graduations) — final, per Monica's direct ask to feel consultive not transactional. Tier names/taglines/features untouched; card images escalate per tier instead.
- ✅ Added future "Grab & Go" budget-friendly self-serve page to BACKLOG.
- ✅ **Nav + Footer converted to light theme, merged and LIVE.** Nav now goes light everywhere except transparent-over-hero on the homepage — previously every other page (gallery, event questionnaire, quince/grad) always showed a dark nav regardless of scroll. Mobile full-screen nav rebuilt to actually match the "Calm/Warm" white slide-in-from-right spec that's been locked in `DESIGN_DECISIONS.md` since June 19 but was never built that way — real bug fix, not just a recolor. Footer flipped to match. This closes out Shawn's "is there more than a color swap" feedback — Nav/Footer/homepage are now a coherent, structurally-updated whole.
- ✅ **Gallery, Quinceañeras, Graduations converted to light theme too — LIVE.** Same treatment as the homepage. Gallery's full-screen lightbox stays dark intentionally (standard photo-viewer UX, same reasoning as the homepage CTA staying dark). Also fixed real leftover pricing text on the quince/grad FAQ and CTA copy that the earlier Packages-component-only pass missed (specific dollar figures like "$450," "$75 rush fee") — reworded to the same consultive framing used everywhere else. SEO meta descriptions on both pages still mention pricing — left alone since that's not visible page content, flagged for Shawn to decide separately.
- ⚠️ **Correction, same day:** the above (Nav/Footer/Gallery/Quince/Grad light theme) was still incremental patching, section by section. Shawn stopped this process directly, said it wasted his time and money, and directed one real full redesign pass instead — see the ORBITAL entry below and `DECISIONS.md`/`DESIGN_DECISIONS.md` for the full account, including a false start on the unrelated configurator project that had to be reverted.
- ✅ **Orbital/circular design language — full redesign pass, LIVE.** Real photos cropped as circles and staggered like balloons clustering, echoing Blue Luna's own crescent-moon/balloon logo — the sitewide signature motif per Shawn's direct brief ("modern, fresh, out of the ordinary, not your usual"). Shipped across Hero (floating circular photo cluster with float animation), WhyMonica (circular accent photo), Packages (numbered circular tier markers), Reviews (twilight glow accent), CTA (orbital ring accents), and circular hero-image crops on Quinceañeras/Graduations/Gallery. See `DESIGN_DECISIONS.md` "ORBITAL / CIRCULAR DESIGN LANGUAGE" for the full locked spec.
- ✅ **Real bug found and fixed: homepage GalleryPreview was unfiltered.** Was fetching every photo Monica's ever uploaded, including non-decor candids, instead of her curated `show_on_website` set — same bug class as the silent-failure pattern found repeatedly this week. Fixed to match the real `/gallery` page's existing filter.
- ✅ **Real bug found and fixed: circular hero images not loading.** Next.js `Image fill` without `priority` never fired for these above-the-fold circular crops (confirmed via devtools — the image request never fired, not a timing delay). Added `priority` + `sizes` sitewide to every above-the-fold circular image.
- ✅ **Homepage photo grid replaced with a real video showcase — LIVE.** Shawn flagged genuine redundancy: the homepage gallery preview and `/gallery` page were the same masonry grid at different sizes. Replaced with a bento layout of real event videos (autoplay muted loop, shimmer sweep on hover), pulling from the 23 real videos already in Studio. `/gallery` stays the deep-browse page; the homepage section is now proof-in-motion, not a smaller copy.
- ✅ **All 48 existing Studio uploads defaulted to `show_on_website=true`** — Shawn's explicit executive call. Studio is brand new and Monica hasn't started real curation yet; she only uploaded things she already liked, so defaulting everything live unblocks today's content work. Revisit with real curation once she's actively using Studio.
- 🟡 **Open, needs Shawn/Monica:** the "200+ Events Styled" hero stat has never been verified as real — see NOW above.
- 🟡 **Open, scoped as its own project:** live Instagram/Facebook feed integration, routed through Studio's existing hearts/stars system rather than a disconnected API pull — see NOW above.
- ✅ **Real bug found and fixed: video showcase grid had mismatched spans, causing gaps and an orphaned tile.** Shawn caught this via screenshots (desktop, reported same on phone). The bento grid's tile widths summed to 9 across a 6-column track — didn't divide evenly, so the browser's auto-placement improvised, leaving a dead gap and pushing the 4th video down with empty space above it. Fixed to a 4-column track with spans that sum exactly per row. Visually verified before merging.
- ✅ **Second real bug found and fixed: the "big" video tile visually overlapped the tile below it, worse on mobile.** Shawn caught this via real phone screenshots. Root cause: the tile had a hardcoded `minHeight` (360px) taller than its actual grid-allocated row height, and CSS Grid doesn't clip overflowing content by default — so it spilled downward into the next tile's space. Fixed by removing the hardcoded height entirely (tiles now always fill exactly their grid cell). Also added a white "mat" frame around each tile so adjacent similarly-colored videos read as clearly separate cards, and widened the grid gap. Desktop visually verified; mobile automation was unreliable in-session (`resize_window` didn't actually change the effective viewport, confirmed via JS) — fix is structurally verified instead (the overflow mechanism no longer exists at any width) but ask Shawn to confirm on his real phone.
- ✅ **Hero video swapped to the quinceañera balloon garland arch, per Jony's review — LIVE.** Shawn asked Jony to check for a better hero video. The outdoor "2026" marquee clip previously live showed a chain-link fence and cracked concrete in frame; the quinceañera clip (indoor, controlled lighting, lit floral-projection backdrop) reads noticeably more premium. One candidate (a birthday clip) was disqualified outright — a real child's photo was visible in the background.
- ✅ **Real bug found and fixed: the new hero video didn't actually play.** The quinceañera source was a raw iPhone `.mov` — same documented issue already known elsewhere in this repo (video-thumbnail system): metadata (moov atom) stored at the end of the file blocks browser playback. Confirmed via devtools it never left `readyState 0`. Fixed by installing `ffmpeg-static` via npm (no system install needed), downloading the source, re-encoding to a faststart `.mp4` (libx264, audio stripped since the hero video is always muted anyway), and re-uploading to Supabase storage via the real service_role JWT (pulled from Supabase's Management API — the key stored in Vercel env was in a wrapped format that didn't work directly for storage uploads). Verified outside the browser: ffmpeg log confirms the moov atom was moved to the front, file is publicly reachable with a clean 200 and range-request support. **Could not get a trustworthy in-browser playback verification this session** — the automated browser tool showed identical `readyState 0` for the already-known-working current video too, indicating a tool/environment limitation rather than new evidence against the fix. Ask Shawn to confirm on a real device.

---

## DONE (2026-07-27)

- ✅ **`/get-a-quote` replaced: inquiry form instead of pricing configurator** — see `DECISIONS.md` "INQUIRY FORM REPLACES CONFIGURATOR" for full reasoning. New `InquiryForm.tsx`, all-white page, no pricing shown anywhere. Feeds the same `leads` table Monica already sees; she quotes manually via the existing Studio estimate tool (no new payment surface built or needed).
- ✅ **Real production bug fixed: lead submission was completely broken (RLS)** — see `DECISIONS.md` for root cause. Not yet deployed — see NOW #3 above.
- ⚠️ **NEXT #1 below ("Configurator redesign") is now superseded** by the decision above — do not resume building real-time-pricing-with-photos work on `/get-a-quote` without a fresh conversation with Shawn first, since the whole premise (showing price live) is what today's change reverses.

---

## DONE (2026-07-07 to 07-09)

- ✅ **Payment ledger rework shipped** (2026-07-09, commit `b74a9a4e`): replaced the fixed 50/50 deposit/balance booleans with a real `estimate_payments` ledger + `src/lib/estimateBalance.ts` shared calculation. Built: discount editor (percent/flat + note), manual "Record Payment" flow (Zelle/cash/check + note), real "Email Estimate to Client" system-send (PDF attached + live link, reply-to Monica), PDF and client page both rewritten to show subtotal/discount/total/paid/owed live. Stripe checkout now charges the actual amount owed instead of a fixed split. Live-tested end-to-end on the real production estimate (added a payment, applied a discount, generated PDF, created a real Stripe session, confirmed math, then cleaned up test data). Full detail in `ESTIMATES_PAYMENTS_AUDIT.md` and `DECISIONS.md`.
- ✅ **Email fully fixed and confirmed working** (2026-07-08): three stacked bugs found and fixed — unverified Resend domain (missing DKIM/SPF since May 14), an invalid `RESEND_API_KEY` in Vercel, and a completely missing MX record so nothing routed mail to Monica's real Namecheap-hosted mailbox at all. Shawn confirmed real-world: **can now both send and receive at `monica@bluelunaevents.com`.** Full detail in `DECISIONS.md`.
- ✅ **SEO/AEO/GEO 5 fixes shipped** (2026-07-08): `layout.tsx` JSON-LD `@type` fixed to `LocalBusiness`; fake `aggregateRating` (50 claimed, 3 shown) removed pending real data; `/quinceaneras` and `/graduations` converted from unnecessary client components to real Server Components, each now has its own tailored `metadata`; `FAQPage` JSON-LD added to both from existing FAQ content; `src/app/sitemap.ts` and `src/app/robots.ts` added. Commit `8951d7b0`.
- ✅ Stripe estimate checkout — `/api/stripe/estimate-checkout` (deposit + balance), webhook updated to write `estimates.deposit_paid`/`balance_paid`/`*_paid_at`/`*_stripe_session_id`/`*_stripe_payment_intent_id`.
- ✅ `/studio/estimates/[id]` detail view — client info, line items, payment status, manual "Mark Paid" for Zelle/cash/check, share link, PDF download.
- ✅ `/api/studio/estimates/[id]/pdf` — PDF receipt via `@react-pdf/renderer`.
- ✅ Fixed real bug: Studio estimates list page never fetched from Supabase (hardcoded empty array) — now fetches and derives display status from `deposit_paid`/`balance_paid`.
- ✅ Fixed real bug: `@react-pdf/renderer` was listed in `package.json` but never installed — `npm install` run, `package-lock.json` corrected.
- ✅ `STUDIO_PASSWORD` set (2026-07-08) — turned out the env var already existed but was blank (Shawn had created a placeholder earlier), which is likely why Studio login wasn't working. Value lives in Vercel + local `.env.local`, not in any committed doc.
- ⏳ Still needed before Lane A item 1 is fully done: confirm Stripe test/live mode (item 2 above), then live end-to-end test with Stripe test card `4242 4242 4242 4242` on the deployed site. A real test estimate already exists for this: `/q/6644927be9376058f4b3fa5dac11f034`.

---

## COMPLETED (Phase 1 core — do not reopen)

- ✅ config.ts consolidation — PACKAGE_CATALOG, ADD_ONS, PRICING_RULES, CONFIGURATOR_EVENT_TYPES, getPackagesForEvent()
- ✅ Packages.tsx, quinceaneras/page.tsx, graduations/page.tsx — import from config.ts
- ✅ src/lib/pricing.ts — computeTotal(), computeCustomTotal(), CustomBuild type, all rate constants, formatPrice()
- ✅ src/lib/supabase.ts — Lead type extended with all configurator fields incl. custom_build + custom_request
- ✅ src/components/ui/PackageConfigurator.tsx — 4-step dual-path configurator (package + à la carte custom build)
- ✅ src/app/get-a-quote/page.tsx — uses PackageConfigurator
- ✅ Supabase schema — all new columns live (ALTER TABLE run May 14)
- ✅ actions.ts — full insert of all fields, returns leadId
- ✅ Stripe Checkout — /api/stripe/checkout + /api/stripe/webhook + /booking-confirmed
- ✅ Resend emails — Monica notification + client confirmation (both with world-class HTML design)
- ✅ .claude/settings.json — Stop hook for end-of-session doc updates

---

## NEXT (in order)

1. **Configurator redesign — the core of the frontend rebuild** (APPROVED 2026-07-08, see DECISIONS.md + DESIGN_DECISIONS.md + FRONTEND_REDESIGN_AUDIT.md)
   - Tag gallery photos by component/color (garland tier, backdrop type, palette), not just `event_type` as today — prerequisite data work, owned by Craig/Priya. Vocabulary already exists in `LOOKING_FOR_CATEGORIES` in `config.ts` — nothing to invent.
   - Configurator shows real matching gallery photos as the customer builds, not just a running price total (Jony's core idea)
   - Step 2 restructured so the guided package path is the clear default; "Build My Own" becomes a quieter secondary option, not a co-equal button (Angela's fix)
   - Surface the real deposit/cancellation policy (`PRICING_RULES.depositNonRefundableAfter`) next to the payment CTA — currently exists in code but is never shown to the client
   - **⚠️ Two false starts on this exact item, 2026-07-29** — general "keep going" / "move forward" language was twice misread as approval to start this. Do NOT resume without Shawn explicitly naming this project by name.
2. **Phase 2 — Remaining visual rebuild (Jony-led)**: everything outside the configurator — homepage, Studio, remaining sections — one unified design language across public site + Studio. Not started — Studio still reads utilitarian next to the public site's design system, per the original 2026-07-07 audit; still true.
3. ~~Phase 3 — Camera & Photos~~ ✅ Shipped 2026-08-03 — see DONE.
4. ~~Phase 4 — Calendar/Booking~~ ✅ Shipped 2026-08-03 — see DONE. iCloud two-way sync itself is still a real future follow-on (schema is ready for it).
5. ~~Phase 5 — Leads, Contacts, Email~~ ✅ Shipped 2026-08-03 — see DONE. SMS bulk-send activation still needs Shawn's Twilio account + A2P 10DLC registration.
6. ~~Phase 6 — Social / Caption Assistance~~ Built 2026-08-03, then **scratched the same day** on Shawn's direct call after seeing the real export ("looks horrible") — see DONE + `DECISIONS.md`. Heart-only in Studio now. Code left in place, unlinked, in case real Instagram auto-posting (a separate, bigger future project) ever makes this worth revisiting.
7. Component photos for custom builder — Image Agent task (see AGENTS.md → Image Agent). Source or generate 15–20 images for à la carte options in Step3Custom, from @BlueLunaMagic Instagram.
8. Next.js upgrade (14.2 → 16.x) — own session, test build after.

---

## BLOCKED

*(none currently — Google Calendar approach resolved 2026-07-07, see DECISIONS.md)*

---

## BACKLOG

1. Admin leads dashboard — superseded by Phase 5's real Leads system above.
2. Dynamic gallery (Supabase-backed, Monica manages photos without code deploy) — largely satisfied by the existing Studio media pipeline; revisit if gaps remain after Phase 3.
3. bl_pricing.json — decide: add to .gitignore? (contains private home address)
4. Next.js upgrade — currently on 14.2, needs upgrade to 16.x to fix 5 remaining npm audit
   vulnerabilities (DoS, XSS, cache poisoning). Deferred — low risk for this site type but
   must be done before any future launch hardening. Run as its own session, test build after.
5. **"Grab & Go" — separate, budget-friendly, self-serve page** (added 2026-07-29, per Shawn/Monica)
   Future work, not scheduled yet. Mirrors the dual self-serve + consultative model
   `FRONTEND_REDESIGN_AUDIT.md` found Air With Flair Decor already running in this exact
   industry — pairs with the now-final "no pricing on Packages" decision by giving
   price-sensitive clients their own transparent, self-serve path instead of pricing
   living on the main site.

---

## SESSION UPDATE TEMPLATE

Use this at session end:

```md
### Session Update (YYYY-MM-DD)
- Done:
  - ...
- Moved to NEXT:
  - ...
- Added to BACKLOG:
  - ...
- Blockers:
  - ...
```
