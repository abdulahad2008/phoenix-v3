export interface AlertMessage {
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  brandId?: string;
  timestamp?: string;
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

// FIX(review): unsanitized user input in Markdown → escape special chars to prevent injection
function escapeMd(text: string): string {
  return text.replace(/([*_`\[\]])/g, "\\$1");
}

export async function sendAlert(alert: AlertMessage, config: TelegramConfig): Promise<boolean> {
  const emoji = { critical: "🔴", warning: "🟡", info: "🟢" };
  const safeTitle = escapeMd(alert.title);
  const safeMessage = escapeMd(alert.message);
  const safeBrandId = alert.brandId ? escapeMd(alert.brandId) : undefined;
  const text = `${emoji[alert.severity]} *${safeTitle}*\n${safeMessage}${safeBrandId ? `\nBrand: ${safeBrandId}` : ""}\n${alert.timestamp ?? new Date().toISOString()}`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${config.botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: config.chatId,
        text,
        parse_mode: "Markdown",
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function getTelegramConfig(): TelegramConfig {
  return {
    botToken: process.env.TELEGRAM_ALERT_BOT_TOKEN ?? "",
    chatId: process.env.TELEGRAM_ALERT_CHAT_ID ?? "",
  };
}
