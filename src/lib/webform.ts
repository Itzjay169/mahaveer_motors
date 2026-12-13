export interface WebformForwardPayload {
  subject: string;
  name: string;
  email?: string;
  phone?: string;
  message: string;
  extra?: Record<string, string | number | null | undefined>;
}

/**
 * Forwards form submissions server-side to Web3Forms when WEB3FORMS_ACCESS_KEY is set.
 * Never throws so local SQLite persistence still succeeds if Web3Forms is unconfigured or offline.
 */
export async function forwardToWebform(
  payload: WebformForwardPayload
): Promise<{ forwarded: boolean; status?: number }> {
  const accessKey = process.env.WEB3FORMS_ACCESS_KEY?.trim();
  if (!accessKey) {
    return { forwarded: false };
  }

  const body: Record<string, string> = {
    access_key: accessKey,
    subject: payload.subject,
    from_name: "M/S Mahaveer Motors Website",
    name: payload.name,
    message: payload.message,
  };
  if (payload.email?.trim()) body.email = payload.email.trim();
  if (payload.phone?.trim()) body.phone = payload.phone.trim();

  if (payload.extra) {
    for (const [key, val] of Object.entries(payload.extra)) {
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        body[key] = String(val);
      }
    }
  }

  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return { forwarded: res.ok, status: res.status };
  } catch {
    return { forwarded: false };
  }
}
