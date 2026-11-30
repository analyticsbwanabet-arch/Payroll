import nodemailer from "nodemailer";

const GMAIL_USER = process.env.GMAIL_USER || "analytics.bwanabet@gmail.com";

// One pooled connection reused for the whole batch. Gmail throttles ("454-4.7.0 Too many
// login attempts") when every message opens a fresh SMTP login, which is what happened
// when sending ~130 payslips in one go.
const transporter = nodemailer.createTransport({
  service: "gmail",
  pool: true,
  maxConnections: 1,
  maxMessages: 500,
  rateDelta: 1000,
  rateLimit: 2, // at most 2 messages per second
  auth: {
    user: GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isTransient(err: any): boolean {
  const msg = String(err?.message || err || "");
  return (
    err?.responseCode === 454 ||
    err?.responseCode === 421 ||
    /454[- ]4\.7\.0/.test(msg) ||
    /Too many login attempts/i.test(msg) ||
    /try again later/i.test(msg)
  );
}

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean; error?: string }> {
  const delays = [0, 5000, 20000, 60000]; // retry after 5s, 20s, 60s on a Gmail throttle
  let lastErr: any;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await sleep(delays[attempt]);
    try {
      await transporter.sendMail({
        from: `BwanaBet Payroll <${GMAIL_USER}>`,
        to,
        subject,
        html,
      });
      return { success: true };
    } catch (err: any) {
      lastErr = err;
      if (!isTransient(err)) break;
    }
  }
  return { success: false, error: lastErr?.message || "Send failed" };
}
