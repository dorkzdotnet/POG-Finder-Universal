# POG WARS online rankings — store 1518
Shared by Universal and Android. Initials are exactly three ASCII letters; a small denylist applies in both the client and server. A random installation token identifies each local player; two devices with the same initials are separate entries. No real names, employee IDs, planograms, or barcode data are transmitted.

The Supabase Edge Function accepts a limited JSON protocol. Only its server credential may invoke the security-invoker SQL routine. The private `pog_wars.runs` table is inaccessible to ordinary clients. No secret/service key is embedded in either app. The client publishable key is intentionally public.

The board is opt-in. A server-issued ticket must exist before a run can submit; a run started offline remains local. If connection drops during an eligible run, the completed run is queued for retry, up to 20 entries (tickets expire after seven days). A reset clears only the device's local personal best. Existing scores from earlier releases are never uploaded. Weeks start Monday and months use Pacific time; ranking periods are based on server submission date. One highest score per installation in each period, top 50 shown.

The server enforces ticket ownership, one submission per ticket, timing envelopes, upper score bounds from the wave economy, and rate limits. This is light anti-cheat for a friendly arcade board, not authoritative simulation replay; intentionally modified clients can still fabricate plausible runs. Public app users can opt in without employee authentication. Three letters and a denylist do not eliminate every offensive combination; moderate as needed.

## Administration
In the Supabase dashboard, use Table Editor, schema `pog_wars`, table `runs`. Accepted rows have a non-null submitted_at. Mark hidden=true on invalid scores to remove them from all rankings. Do not reveal player_hash. To start a new competition, change the shared balance version and update schema/function/client together; do not mix scores from changed mechanics. Do not delete stored PDFs or aisle data.

## Updated ranked rules (balanced-v2)
New Universal and Android clients submit only to balanced-v2. Previous standings remain accessible through the Previous tab and older installations continue on balanced-v1. Existing queued tickets without a version are retried against balanced-v1, not reclassified. Apply balanced-v2.sql before deploying the updated Edge Function. Separate current local personal best storage avoids mixing the old and preview mechanics.

## Nightmare balance (balanced-v3)
Apply balanced-v3.sql, then deploy the updated Edge Function. New clients use v3 only for current runs; v2 (Previous) and v1 (Original) scores are retained and readable, with original queued submissions routed to their ticket version. Local best is versioned separately; no existing rank or score is deleted.
