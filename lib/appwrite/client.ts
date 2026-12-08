import "server-only";

export const APPWRITE_DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "6b182c670010844b71e9";
export const APPWRITE_BUCKET_ID = process.env.APPWRITE_BUCKET_ID || "velosig_storage";

export function getAppwriteConfig() {
  const endpoint = (process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || "").replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || "";
  const apiKey = process.env.APPWRITE_API_KEY?.trim() || "";
  if (!endpoint || !projectId) {
    throw new Error("APPWRITE_ENDPOINT and APPWRITE_PROJECT_ID must be set");
  }
  return { endpoint, projectId, apiKey };
}

export function getAppwriteAdminHeaders(contentType = "application/json"): HeadersInit {
  const { projectId, apiKey } = getAppwriteConfig();
  if (!apiKey) throw new Error("APPWRITE_API_KEY is not set");
  return {
    ...(contentType ? { "content-type": contentType } : {}),
    "x-appwrite-project": projectId,
    "x-appwrite-key": apiKey,
  };
}
