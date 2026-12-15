<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep teacher data behind authenticated server functions and owner-scoped RLS; hardware units use a credential-verified public ingestion endpoint, never direct table access.
- Serialize classroom submissions and teacher controls with a session row lock in PostgreSQL; this keeps counters and answer-window closure reliable under concurrency.
- Publish aggregate session changes through Realtime; only the teacher dashboard subscribes to session and quiz changes.
- Provision per-device credentials once through teacher-authenticated functions and store only their hashes; physical submissions resolve the owner’s active session server-side with idempotent event IDs.
- Generate downloadable reports from persisted aggregate report JSON with jsPDF, keeping PDF work entirely in the browser.
- Scope dashboard query caches by authenticated user ID so sign-out and account changes cannot display the prior teacher's data.
- Scope experimental color palettes to the dashboard's data-theme attribute and keep selection in React state; previewing colors must not modify classroom data or the saved brand default.
- Pass the active data-theme to the portaled palette menu; monochrome palettes neutralize non-response colors while preserving the four hardware signal tokens.
