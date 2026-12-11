import "server-only";

export type AlertLead = {
  platform: string;
  personName?: string | null;
  username?: string | null;
  score: number;
  postUrl: string;
  email?: string | null;
  company?: string | null;
};

export async function dispatchAlert(
  webhookUrl: string,
  webhookType: string,
  lead: AlertLead
): Promise<void> {
  const name = lead.personName || lead.username || "Anonymous";
  const scoreBadge = lead.score >= 85 ? "🔥 Hot" : lead.score >= 70 ? "⚡ Good" : "📌 Lead";

  try {
    if (webhookType === "slack") {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blocks: [
            { type: "header", text: { type: "plain_text", text: `${scoreBadge} Lead Found — ${name}` } },
            { type: "section", fields: [
              { type: "mrkdwn", text: `*Platform:* ${lead.platform}` },
              { type: "mrkdwn", text: `*Score:* ${lead.score}` },
              { type: "mrkdwn", text: `*Company:* ${lead.company ?? "—"}` },
              { type: "mrkdwn", text: `*Email:* ${lead.email ?? "—"}` },
            ]},
            { type: "section", text: { type: "mrkdwn", text: `<${lead.postUrl}|Open Thread & Reply>` } },
          ],
        }),
      });
    } else if (webhookType === "discord") {
      const color = lead.score >= 85 ? 0x22c55e : lead.score >= 70 ? 0xeab308 : 0x6b7280;
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embeds: [{
            title: `${scoreBadge} Lead — ${name}`,
            color,
            fields: [
              { name: "Platform", value: lead.platform, inline: true },
              { name: "Score", value: String(lead.score), inline: true },
              { name: "Company", value: lead.company ?? "—", inline: true },
              { name: "Email", value: lead.email ?? "—", inline: true },
            ],
            url: lead.postUrl,
          }],
        }),
      });
    } else {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "lead", lead }),
      });
    }
  } catch {
    // Non-fatal: alert failure must not break lead generation
  }
}
