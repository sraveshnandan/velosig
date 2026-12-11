"use client";

import { useState } from "react";
import { platformMeta } from "@/components/app/brand";
import type { LeadPlatform } from "@/db/schema";
import { cn, displayPostUrl, externalUrl } from "@/lib/utils";

function initials(name: string) {
  const parts = name.replace(/^@/, "").split(/[\s_]+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?").slice(0, 2);
}

/**
 * Author avatar captured at extraction time from the source API/DOM.
 * Hotlinks the public image URL (no binary storage, no extra server fetch);
 * falls back to initials if the URL is missing, invalid, or fails to load.
 */
export function LeadAvatar({
  name,
  imageUrl,
  platform,
  size = "sm",
  resetKey,
}: {
  name: string;
  imageUrl?: string | null;
  platform: string;
  size?: "sm" | "lg";
  resetKey?: string;
}) {
  const url = externalUrl(imageUrl);
  const failKey = `${resetKey ?? ""}|${url ?? ""}`;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor === failKey;
  const dims = size === "sm" ? "size-8 text-[11px]" : "size-11 text-sm";
  const meta = platformMeta[platform as LeadPlatform] ?? platformMeta.web;
  return (
    <span className="relative inline-grid shrink-0 place-items-center">
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedFor(failKey)}
          className={cn("rounded-full bg-secondary object-cover", dims)}
        />
      ) : (
        <span className={cn("grid place-items-center rounded-full bg-secondary font-semibold text-muted-foreground", dims)}>
          {initials(name)}
        </span>
      )}
      {meta && (
        <span
          title={meta.label}
          className={cn(
            "absolute -right-0.5 -bottom-0.5 grid size-3.5 place-items-center rounded-full text-[8px] font-bold ring-2 ring-background",
            meta.className
          )}
        >
          {meta.label.charAt(0)}
        </span>
      )}
    </span>
  );
}

/** First image attached to the lead's post, when the source exposed one. Hides itself on load error. */
export function PostImage({
  imageUrl,
  postUrl,
  resetKey,
}: {
  imageUrl?: string | null;
  postUrl?: string | null;
  resetKey?: string;
}) {
  const url = externalUrl(imageUrl);
  const failKey = `${resetKey ?? ""}|${url ?? ""}`;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor === failKey;
  if (!url || failed) return null;
  const href = displayPostUrl(postUrl) ?? url;
  return (
    <a href={href} target="_blank" rel="noreferrer" title="Open the original post" className="block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Image from the original post"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedFor(failKey)}
        className="max-h-72 w-full rounded-lg border border-border/60 bg-secondary/30 object-contain"
      />
    </a>
  );
}
