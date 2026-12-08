import "server-only";
import { APPWRITE_BUCKET_ID, getAppwriteConfig } from "@/lib/appwrite/client";

export async function uploadStorageFile({
  fileId = "unique()",
  filename,
  contentType,
  bytes,
}: {
  fileId?: string;
  filename: string;
  contentType: string;
  bytes: Uint8Array | string;
}) {
  const { endpoint, projectId, apiKey } = getAppwriteConfig();
  if (!apiKey) throw new Error("APPWRITE_API_KEY is not set");

  const form = new FormData();
  form.append("fileId", fileId);
  const blobPart = typeof bytes === "string" ? bytes : Buffer.from(bytes);
  form.append("file", new Blob([blobPart], { type: contentType }), filename);

  const res = await fetch(`${endpoint}/storage/buckets/${APPWRITE_BUCKET_ID}/files`, {
    method: "POST",
    headers: {
      "x-appwrite-project": projectId,
      "x-appwrite-key": apiKey,
    },
    body: form,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { $id?: string; message?: string };
  if (!res.ok || !data.$id) {
    throw new Error(data.message || `Appwrite Storage upload failed (${res.status})`);
  }
  return {
    fileId: data.$id,
    viewUrl: `${endpoint}/storage/buckets/${APPWRITE_BUCKET_ID}/files/${data.$id}/view?project=${projectId}`,
  };
}
