# NPAO platform credentials checklist

The backend is deployed as the Vercel project `npao-platform` on the GPTPAT team. It boots without secrets and defaults to the `.ics` calendar and CSV/markdown project-tool fallbacks.

**Live URL:** https://npao-platform.vercel.app  (also https://npao-platform-gptpat.vercel.app)

Set secrets in Vercel (not in git): Project **npao-platform** → Settings → Environment Variables. Apply each one to Production, Preview, and Development unless noted. After saving, redeploy so the new values are picked up.

Non-secret values already set:

- `NODE_ENV=production`
- `NPAO_CALENDAR=ics`
- `NPAO_PM=csv`
- `NPAO_LLM_ENABLED=false`

---

## Google Calendar OAuth

Env vars (from `server/.env.example`):

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `GOOGLE_CALENDAR_ACCESS_TOKEN` (optional short-lived token instead of a refresh token)
- `GOOGLE_CALENDAR_ID` (defaults to `primary` if unset)

Steps:

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project.
2. Enable the **Google Calendar API**.
3. APIs & Services → OAuth consent screen: configure an app (External or Internal). Add yourself as a test user if the app is in testing.
4. APIs & Services → Credentials → Create credentials → OAuth client ID → **Web application**.
5. Add authorized redirect URIs (replace `npao-platform.vercel.app` with the production URL, no trailing slash):
   - `https://npao-platform.vercel.app/api/oauth/google/callback`
   - `http://localhost:8787/api/oauth/google/callback` (local)
6. Scopes to request:
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.readonly` (or `calendar.freebusy` plus events, if you prefer least privilege)
   - `https://www.googleapis.com/auth/calendar.freebusy`
7. Copy the client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel.
8. Complete the OAuth consent flow once (any tool that can do an installed/web OAuth exchange is fine) and store the resulting refresh token in `GOOGLE_REFRESH_TOKEN`. The server refreshes access tokens from that value; you do not need to keep `GOOGLE_CALENDAR_ACCESS_TOKEN` populated.

Then call write with `{ "calendar": "google" }`.

---

## Microsoft Graph / Outlook

Env vars:

- `MS_CLIENT_ID`
- `MS_CLIENT_SECRET`
- `MS_TENANT_ID` (use `common` for personal + work accounts, or your directory ID)
- `MS_REFRESH_TOKEN`
- `MS_GRAPH_ACCESS_TOKEN` (optional short-lived token instead of a refresh token)
- `MS_USER_EMAIL` (mailbox whose schedule is read for free/busy)

Steps:

1. In [Microsoft Entra admin center](https://entra.microsoft.com/) → App registrations → New registration.
2. Name it (for example, “NPAO Calendar”). Supported account types: personal + work, or single tenant, to match `MS_TENANT_ID`.
3. Add a Web redirect URI:
   - `https://npao-platform.vercel.app/api/oauth/microsoft/callback`
   - `http://localhost:8787/api/oauth/microsoft/callback`
4. Certificates & secrets → New client secret. Copy the **value** into `MS_CLIENT_SECRET` immediately.
5. API permissions → Microsoft Graph → Delegated:
   - `Calendars.ReadWrite`
   - `offline_access`
   - `User.Read` (usual sign-in)
   Grant admin consent if the tenant requires it.
6. Copy the Application (client) ID into `MS_CLIENT_ID`, and the Directory (tenant) ID into `MS_TENANT_ID` if you are not using `common`.
7. Complete the OAuth auth-code flow with those scopes, then store the refresh token in `MS_REFRESH_TOKEN`. Set `MS_USER_EMAIL` to the mailbox to query.

Then call write with `{ "calendar": "outlook" }`.

---

## Asana personal access token

Env vars:

- `ASANA_ACCESS_TOKEN`
- `ASANA_WORKSPACE_GID`
- `ASANA_PROJECT_GID`

Steps:

1. In Asana, open [developer apps / personal access tokens](https://app.asana.com/0/my-apps) (Settings → Apps → Personal access tokens, or the Developers console).
2. Create a token for NPAO. Copy it once into `ASANA_ACCESS_TOKEN`.
3. From the Asana URL or API, copy the workspace GID and the project GID where tasks should land.

Then call write with `{ "pm": "asana", "projectId": "<optional override>" }`.

---

## Jira API token

Env vars:

- `JIRA_HOST` (site URL, for example `https://your-site.atlassian.net`)
- `JIRA_EMAIL` (Atlassian account email)
- `JIRA_API_TOKEN`
- `JIRA_PROJECT_KEY`
- `JIRA_ISSUE_TYPE` (optional, defaults to `Task`)

Steps:

1. Create an API token at [id.atlassian.com/manage-profile/security/api-tokens](https://id.atlassian.com/manage-profile/security/api-tokens).
2. Put the token in `JIRA_API_TOKEN`, your login email in `JIRA_EMAIL`, and the site base URL in `JIRA_HOST` (no trailing slash).
3. Set `JIRA_PROJECT_KEY` to the project key (for example `NPAO`).

Then call write with `{ "pm": "jira" }`.

---

## Monday.com API token

Env vars:

- `MONDAY_API_TOKEN`
- `MONDAY_BOARD_ID`
- `MONDAY_GROUP_ID` (optional group on that board)

Steps:

1. In Monday, open your avatar → Developers → or [Administration → API](https://monday.com/) and generate an API token (v2).
2. Put the token in `MONDAY_API_TOKEN`.
3. Open the target board and copy its numeric ID into `MONDAY_BOARD_ID`. Optionally set `MONDAY_GROUP_ID`.

Then call write with `{ "pm": "monday" }`.

---

## After filling secrets

Redeploy the `npao-platform` project (or push a commit) so Vercel injects the new variables. Until these are set, keep using `{ "calendar": "ics", "pm": "csv" }` or `"pm": "markdown"`.
