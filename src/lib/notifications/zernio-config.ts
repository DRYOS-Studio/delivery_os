export type ZernioWhatsAppConfig = {
  apiKey: string;
  accountId: string;
  apiBaseUrl: string;
};

export function getZernioWhatsAppConfig(): ZernioWhatsAppConfig | null {
  const apiKey = process.env.ZERNIO_API_KEY?.trim();
  const accountId = process.env.ZERNIO_WHATSAPP_ACCOUNT_ID?.trim();
  if (!apiKey || !accountId) return null;

  const apiBaseUrl =
    process.env.ZERNIO_API_BASE_URL?.trim().replace(/\/$/, "") ??
    "https://zernio.com/api";

  return { apiKey, accountId, apiBaseUrl };
}

export function isZernioWhatsAppConfigured(): boolean {
  return getZernioWhatsAppConfig() !== null;
}