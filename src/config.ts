const rawBaseUrl = import.meta.env["VITE_CASCADEIQ_API_BASE_URL"];

function getBaseUrl(): string {
  if (!rawBaseUrl) {
    throw new Error("VITE_CASCADEIQ_API_BASE_URL is required. Add it to .env.local.");
  }

  const value = rawBaseUrl.replace(/\/+$/, "");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("VITE_CASCADEIQ_API_BASE_URL must be a valid absolute URL.");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("VITE_CASCADEIQ_API_BASE_URL must use http or https.");
  }
  if (import.meta.env.PROD && url.protocol !== "https:") {
    throw new Error("VITE_CASCADEIQ_API_BASE_URL must use https in production.");
  }
  return value;
}

export const config = {
  apiBaseUrl: getBaseUrl(),
  useMock: import.meta.env["VITE_CASCADEIQ_USE_MOCK"] === "true",
  isDevelopment: import.meta.env.DEV,
} as const;
