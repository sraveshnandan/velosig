import React from "react";

export function TelegramLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path
        d="M17.4 7.2L5.8 11.7C5 12 5 12.5 5.7 12.7L8.7 13.6L15.6 9.3C15.9 9.1 16.2 9.2 16 9.4L10.4 14.5L10.2 17.5C10.5 17.5 10.7 17.4 10.9 17.2L12.5 15.6L15.9 18.1C16.5 18.4 17 18.3 17.1 17.5L19.3 7.9C19.5 7.1 19 6.7 17.4 7.2Z"
        fill="white"
      />
    </svg>
  );
}

export function SlackLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      {/* Red */}
      <path d="M5.04 14.64a2.16 2.16 0 1 1-2.16-2.16h2.16v2.16zm1.08 0a2.16 2.16 0 0 1 4.32 0v5.4a2.16 2.16 0 0 1-4.32 0v-5.4z" fill="#E01E5A" />
      {/* Green */}
      <path d="M9.36 5.04a2.16 2.16 0 1 1 2.16-2.16v2.16h-2.16zm0 1.08a2.16 2.16 0 0 1 0 4.32H3.96a2.16 2.16 0 0 1 0-4.32h5.4z" fill="#36C5F0" />
      {/* Yellow */}
      <path d="M18.96 9.36a2.16 2.16 0 1 1 2.16 2.16h-2.16v-2.16zm-1.08 0a2.16 2.16 0 0 1-4.32 0V3.96a2.16 2.16 0 0 1 4.32 0v5.4z" fill="#2EB67D" />
      {/* Blue */}
      <path d="M14.64 18.96a2.16 2.16 0 1 1-2.16 2.16v-2.16h2.16zm0-1.08a2.16 2.16 0 0 1 0-4.32h5.4a2.16 2.16 0 0 1 0 4.32h-5.4z" fill="#ECB22E" />
    </svg>
  );
}

export function DiscordLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#5865F2" />
      <path
        d="M17.8 7.5C16.6 6.9 15.3 6.6 14 6.4C13.8 6.7 13.6 7.1 13.5 7.4C12.1 7.2 10.7 7.2 9.3 7.4C9.2 7.1 9 6.7 8.8 6.4C7.5 6.6 6.2 6.9 5 7.5C3.2 10.2 2.7 12.8 3 15.3C4.2 16.2 5.4 16.7 6.6 17.1C6.9 16.7 7.2 16.3 7.4 15.8C7 15.7 6.6 15.5 6.2 15.3C6.3 15.2 6.4 15.1 6.5 15C8.9 16.1 11.5 16.1 13.9 15C14 15.1 14.1 15.2 14.2 15.3C13.8 15.5 13.4 15.7 13 15.8C13.2 16.3 13.5 16.7 13.8 17.1C15 16.7 16.2 16.2 17.4 15.3C17.7 12.5 17 9.9 17.8 7.5ZM8.5 13.7C7.8 13.7 7.2 13.1 7.2 12.3C7.2 11.5 7.8 10.9 8.5 10.9C9.2 10.9 9.8 11.5 9.8 12.3C9.8 13.1 9.2 13.7 8.5 13.7ZM14.3 13.7C13.6 13.7 13 13.1 13 12.3C13 11.5 13.6 10.9 14.3 10.9C15 10.9 15.6 11.5 15.6 12.3C15.6 13.1 15 13.7 14.3 13.7Z"
        fill="white"
      />
    </svg>
  );
}

export function ResendLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#000000" />
      <path
        d="M6.5 7.5H12C14.4853 7.5 16.5 9.51472 16.5 12C16.5 14.4853 14.4853 16.5 12 16.5H6.5V7.5Z"
        stroke="white"
        strokeWidth="1.8"
      />
      <path d="M12 12L17.5 17.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SendGridLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect x="2" y="2" width="9" height="9" rx="2" fill="#1A82E2" />
      <rect x="13" y="2" width="9" height="9" rx="2" fill="#002C77" />
      <rect x="2" y="13" width="9" height="9" rx="2" fill="#002C77" />
      <rect x="13" y="13" width="9" height="9" rx="2" fill="#1A82E2" />
    </svg>
  );
}

export function WhatsAppLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <path
        d="M12 5.2c-3.75 0-6.8 3.05-6.8 6.8 0 1.2.31 2.33.86 3.31L5.2 18.8l3.6-.83A6.78 6.78 0 0 0 12 18.8c3.75 0 6.8-3.05 6.8-6.8S15.75 5.2 12 5.2Z"
        fill="white"
      />
      <path
        d="M15.3 13.6c-.17-.09-1-.49-1.16-.55-.16-.06-.27-.09-.39.09-.11.17-.45.55-.55.66-.1.11-.2.13-.37.04-.17-.09-.72-.27-1.37-.85-.5-.45-.85-.99-.95-1.16-.1-.17-.01-.26.07-.34.08-.08.17-.2.26-.3.09-.1.11-.17.17-.28.06-.11.03-.21-.01-.3-.04-.09-.39-.94-.53-1.28-.14-.34-.28-.29-.39-.3h-.33c-.11 0-.3.04-.45.21-.15.17-.59.58-.59 1.41 0 .83.6 1.63.69 1.74.09.11 1.19 1.82 2.88 2.55.4.17.72.28.96.36.4.13.77.11 1.06.07.32-.05 1-.41 1.14-.8.14-.4.14-.74.1-.81-.04-.07-.15-.11-.32-.2Z"
        fill="#25D366"
      />
    </svg>
  );
}

export function SmartleadLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <defs>
        <linearGradient id="smartlead-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="50%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#smartlead-bg)" />
      <path
        d="M13.8 5.5L7.5 13H11.5L10.2 18.5L16.5 11H12.5L13.8 5.5Z"
        fill="white"
      />
    </svg>
  );
}

export function InstantlyLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <defs>
        <linearGradient id="instantly-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#instantly-bg)" />
      <path
        d="M12.5 5.5L7 13H12L11 18.5L17 11H12L12.5 5.5Z"
        fill="white"
      />
    </svg>
  );
}

export function HubSpotLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#FF7A59" />
      <path
        d="M15.5 10.2V8.2C16.1 7.9 16.5 7.2 16.5 6.5C16.5 5.4 15.6 4.5 14.5 4.5C13.4 4.5 12.5 5.4 12.5 6.5C12.5 7.2 12.9 7.9 13.5 8.2V10.2C12.9 10.4 12.4 10.7 12 11.2L8.5 8.5C8.6 8.2 8.6 7.9 8.6 7.5C8.6 6.1 7.5 5 6.1 5C4.7 5 3.6 6.1 3.6 7.5C3.6 8.9 4.7 10 6.1 10C6.5 10 6.8 9.9 7.1 9.8L10.6 12.5C10.2 13.3 10.2 14.2 10.6 15L7.1 17.7C6.8 17.6 6.5 17.5 6.1 17.5C4.7 17.5 3.6 18.6 3.6 20C3.6 21.4 4.7 22.5 6.1 22.5C7.5 22.5 8.6 21.4 8.6 20C8.6 19.6 8.5 19.3 8.4 19L12 16.3C12.4 16.8 12.9 17.1 13.5 17.3V19.3C12.9 19.6 12.5 20.3 12.5 21C12.5 22.1 13.4 23 14.5 23C15.6 23 16.5 22.1 16.5 21C16.5 20.3 16.1 19.6 15.5 19.3V17.3C16.8 17 17.8 15.9 18.2 14.5H20.2C20.5 15.1 21.2 15.5 21.9 15.5C23 15.5 23.9 14.6 23.9 13.5C23.9 12.4 23 11.5 21.9 11.5C21.2 11.5 20.5 11.9 20.2 12.5H18.2C17.8 11.1 16.8 10.5 15.5 10.2ZM14.5 15.5C13.4 15.5 12.5 14.6 12.5 13.5C12.5 12.4 13.4 11.5 14.5 11.5C15.6 11.5 16.5 12.4 16.5 13.5C16.5 14.6 15.6 15.5 14.5 15.5Z"
        fill="white"
      />
    </svg>
  );
}

export function OpenAILogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#10A37F" />
      <path
        d="M17.85 10.78a3.58 3.58 0 0 0-.31-2.94 3.63 3.63 0 0 0-3.9-1.74A3.59 3.59 0 0 0 10.94 5a3.63 3.63 0 0 0-3.46 2.51 3.58 3.58 0 0 0-2.39 1.74 3.63 3.63 0 0 0 .45 4.25 3.58 3.58 0 0 0 .31 2.94 3.63 3.63 0 0 0 3.9 1.74A3.59 3.59 0 0 0 12.45 19a3.63 3.63 0 0 0 3.46-2.51 3.58 3.58 0 0 0 2.39-1.74 3.63 3.63 0 0 0-.45-3.97Zm-5.4 7.26a2.69 2.69 0 0 1-1.73-.63l.09-.05 2.87-1.66a.47.47 0 0 0 .24-.41v-4.05l1.21.7a.04.04 0 0 1 .02.03v3.36a2.71 2.71 0 0 1-2.7 2.71Zm-5.82-2.48a2.7 2.7 0 0 1-.32-1.82l.09.05 2.87 1.66a.47.47 0 0 0 .47 0l3.51-2.03v1.4a.04.04 0 0 1-.02.04l-2.91 1.68a2.71 2.71 0 0 1-3.69-.98Zm-.76-6.29a2.7 2.7 0 0 1 1.41-1.19v3.41a.46.46 0 0 0 .23.4l3.51 2.02-1.21.7a.04.04 0 0 1-.04 0L6.86 13a2.71 2.71 0 0 1-.99-3.73Zm9.97 2.32-3.51-2.03 1.21-.7a.04.04 0 0 1 .04 0l2.91 1.68a2.71 2.71 0 0 1-.42 4.89v-3.43a.47.47 0 0 0-.23-.41Zm1.21-1.82-.09-.05-2.87-1.66a.47.47 0 0 0-.47 0L10.1 10.1v-1.4a.04.04 0 0 1 .02-.04l2.91-1.68a2.71 2.71 0 0 1 4.02 2.8Zm-7.58 2.49-1.21-.7a.04.04 0 0 1-.02-.04V8.16a2.71 2.71 0 0 1 4.44-2.08l-.09.05-2.87 1.66a.47.47 0 0 0-.24.41l-.01 4.06Zm.66-1.42 1.56-.9 1.56.9v1.8l-1.56.9-1.56-.9v-1.8Z"
        fill="white"
      />
    </svg>
  );
}

export function GoogleGeminiLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <defs>
        <linearGradient id="gemini-star" x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="#0F172A" />
      <path
        d="M12 4.2C12.35 8.45 15.55 11.65 19.8 12C15.55 12.35 12.35 15.55 12 19.8C11.65 15.55 8.45 12.35 4.2 12C8.45 11.65 11.65 8.45 12 4.2Z"
        fill="url(#gemini-star)"
      />
    </svg>
  );
}

export function CerebrasLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#F15A29" />
      <path
        d="M15.8 8.3A5.2 5.2 0 0 0 7 12a5.2 5.2 0 0 0 8.8 3.7"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="15.8" cy="12" r="1.6" fill="white" />
    </svg>
  );
}

export function GroqLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#F55036" />
      <path
        d="M12 6.5A5.5 5.5 0 1 0 17.5 12H13.5"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.4" fill="white" />
    </svg>
  );
}

export function OpenRouterLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#6366F1" />
      <path
        d="M5.5 12H11L15.5 7.5M11 12L15.5 16.5M16 7.5H18.5V10M16 16.5H18.5V14"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HunterLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#FA5320" />
      <circle cx="12" cy="12" r="5" stroke="white" strokeWidth="2" />
      <path d="M12 5V8M12 16V19M5 12H8M16 12H19" stroke="white" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.5" fill="white" />
    </svg>
  );
}

export function ProspeoLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#2563EB" />
      <path
        d="M8.5 17.5V7H13C15.1 7 16.5 8.3 16.5 10.2C16.5 12.1 15.1 13.4 13 13.4H8.5"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ApolloLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#FACC15" />
      <path
        d="M7.5 17.5L12 6.5L16.5 17.5M9.2 14H14.8"
        stroke="#111827"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SnovLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect width="24" height="24" rx="6" fill="#7C3AED" />
      <path
        d="M15.5 8.5C14.8 7.6 13.5 7 12 7C9.8 7 8.5 8.1 8.5 9.6C8.5 12.8 15.5 11.2 15.5 14.4C15.5 15.9 14.2 17 12 17C10.3 17 9 16.3 8.3 15.3"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
