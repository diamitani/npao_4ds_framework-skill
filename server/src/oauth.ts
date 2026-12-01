export async function refreshGoogleAccessToken(env = process.env): Promise<string> {
  if (env.GOOGLE_CALENDAR_ACCESS_TOKEN) return env.GOOGLE_CALENDAR_ACCESS_TOKEN;
  const refresh = env.GOOGLE_REFRESH_TOKEN;
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!refresh || !clientId || !clientSecret) {
    throw new Error(
      "Google Calendar is not configured. Set GOOGLE_CALENDAR_ACCESS_TOKEN or GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN."
    );
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Google token refresh failed: ${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Google token refresh returned no access_token");
  return data.access_token;
}

export async function refreshMicrosoftAccessToken(env = process.env): Promise<string> {
  if (env.MS_GRAPH_ACCESS_TOKEN) return env.MS_GRAPH_ACCESS_TOKEN;
  const refresh = env.MS_REFRESH_TOKEN;
  const clientId = env.MS_CLIENT_ID;
  const clientSecret = env.MS_CLIENT_SECRET;
  const tenant = env.MS_TENANT_ID || "common";
  if (!refresh || !clientId || !clientSecret) {
    throw new Error(
      "Microsoft Graph is not configured. Set MS_GRAPH_ACCESS_TOKEN or MS_CLIENT_ID, MS_CLIENT_SECRET, MS_REFRESH_TOKEN, and optionally MS_TENANT_ID."
    );
  }
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refresh,
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/Calendars.ReadWrite offline_access",
  });
  const res = await fetch(
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    }
  );
  if (!res.ok) throw new Error(`Microsoft token refresh failed: ${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error("Microsoft token refresh returned no access_token");
  return data.access_token;
}
