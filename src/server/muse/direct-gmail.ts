import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";

export interface DirectGmailMessage {
  messageId: string;
  threadId: string;
  subject: string | null;
  sender: string | null;
  messageText: string;
  inReplyTo: string | null;
  date: Date | null;
}

function getDirectGmailCredentials(): { user: string; pass: string } | null {
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "").trim();
  if (!pass) return null;
  const user = process.env.GMAIL_USER?.trim() || "xmotionwrap@gmail.com";
  return { user, pass };
}

export function isDirectGmailConfigured(): boolean {
  return getDirectGmailCredentials() !== null;
}

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    );
}

function extractPlainTextFromRawSource(raw: string): string {
  const headerEnd = raw.search(/\r?\n\r?\n/);
  if (headerEnd === -1) return raw.trim();

  const headers = raw.slice(0, headerEnd);
  const body = raw.slice(headerEnd).trim();

  const boundaryMatch = headers.match(/boundary="?([^"\r\n;]+)"?/i);
  if (!boundaryMatch) {
    const isBase64 = /content-transfer-encoding:\s*base64/i.test(headers);
    const isQp = /content-transfer-encoding:\s*quoted-printable/i.test(headers);
    if (isBase64) {
      try {
        return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8").trim();
      } catch {
        return body;
      }
    }
    return isQp ? decodeQuotedPrintable(body).trim() : body;
  }

  const boundary = boundaryMatch[1];
  const parts = body.split(`--${boundary}`);
  for (const part of parts) {
    if (!/content-type:\s*text\/plain/i.test(part)) continue;
    const partEnd = part.search(/\r?\n\r?\n/);
    if (partEnd === -1) continue;
    const partHeaders = part.slice(0, partEnd);
    const partBody = part.slice(partEnd).trim();
    if (/content-transfer-encoding:\s*base64/i.test(partHeaders)) {
      try {
        return Buffer.from(partBody.replace(/\s+/g, ""), "base64").toString("utf8").trim();
      } catch {
        return partBody;
      }
    }
    if (/content-transfer-encoding:\s*quoted-printable/i.test(partHeaders)) {
      return decodeQuotedPrintable(partBody).trim();
    }
    return partBody;
  }

  return body.slice(0, 1500);
}

export async function fetchRecentDirectGmailByLabel(
  labelName: string,
  limit = 15
): Promise<DirectGmailMessage[]> {
  const creds = getDirectGmailCredentials();
  if (!creds) {
    throw new Error("GMAIL_APP_PASSWORD não configurado.");
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: creds,
    logger: false,
  });

  await client.connect();
  try {
    const lock = await client.getMailboxLock(labelName);
    try {
      const sinceDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const uids = await client.search({ since: sinceDate }, { uid: true });
      if (!uids || uids.length === 0) return [];

      const recentUids = uids.slice(-limit);
      const messages: DirectGmailMessage[] = [];

      for await (const msg of client.fetch(
        recentUids,
        { envelope: true, source: true, uid: true },
        { uid: true }
      )) {
        const envelope = msg.envelope;
        const messageId =
          envelope?.messageId?.trim() || `imap-uid-${msg.uid}`;
        const fromAddr = envelope?.from?.[0];
        const sender = fromAddr
          ? fromAddr.name
            ? `${fromAddr.name} <${fromAddr.address ?? ""}>`
            : fromAddr.address ?? null
          : null;
        const rawText = msg.source ? msg.source.toString("utf8") : "";
        const messageText = extractPlainTextFromRawSource(rawText);

        messages.push({
          messageId,
          threadId: envelope?.inReplyTo?.trim() || messageId,
          subject: envelope?.subject ?? null,
          sender,
          messageText,
          inReplyTo: envelope?.messageId?.trim() || null,
          date: envelope?.date ? new Date(envelope.date) : null,
        });
      }

      return messages;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function sendDirectGmailMessage(params: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string | null;
}): Promise<{ messageId: string }> {
  const creds = getDirectGmailCredentials();
  if (!creds) {
    throw new Error("GMAIL_APP_PASSWORD não configurado.");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: creds,
  });

  const info = await transporter.sendMail({
    from: `X-Flow <${creds.user}>`,
    to: params.to,
    subject: params.subject,
    text: params.body,
    ...(params.inReplyTo
      ? { inReplyTo: params.inReplyTo, references: params.inReplyTo }
      : {}),
  });

  return { messageId: info.messageId || `smtp-${Date.now()}` };
}
