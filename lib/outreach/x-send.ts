import "server-only";

import {
  act,
  clickElement,
  currentUrl,
  elementInfo,
  focusChrome,
  getPreviewUrl,
  openUrl,
  readPage,
  waitForSelector,
} from "@/lib/computer/client";
import { startUserComputer } from "@/lib/computer/store";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type SendResult = {
  ok: boolean;
  error?: string;
  needsLogin?: boolean;
  previewUrl?: string;
  /** True when the message is sitting in the composer (dry run). */
  staged?: boolean;
};

const COMPOSER = '[data-testid="dmComposeTextArea"], div[contenteditable="true"][role="textbox"]';
const DM_BUTTONS = ['[data-testid="sendDMFromProfile"]', '[role="main"] [aria-label="Message"]'];
const SEND_BUTTON = '[data-testid="dmComposerSendButton"]';

/** Finds the profile's Message button, if the account accepts DMs. */
async function findDmButton(id: string): Promise<string | null> {
  for (const selector of DM_BUTTONS) {
    if ((await elementInfo(id, selector)).found) return selector;
  }
  return null;
}

function normalize(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Sends ONE direct message from the user's own X account on their Cloud Computer. Only called after
 * a human approved the exact text. Never retries: the caller decides, and the queue row is claimed
 * before this runs, so a message can't go out twice.
 */
export async function sendXMessage(userId: number, handleRaw: string, messageRaw: string): Promise<SendResult> {
  const handle = handleRaw.replace(/^@/, "").trim();
  const message = normalize(messageRaw);
  if (!handle) return { ok: false, error: "The lead has no X handle." };
  if (message.length < 10) return { ok: false, error: "The message is empty." };

  const info = await startUserComputer(userId).catch((err) => {
    throw new Error((err as Error).message || "The cloud computer could not start.");
  });

  try {
    await openUrl(info.id, `https://x.com/${handle}`);
    await sleep(4_000);
    await focusChrome(info.id);

    const url = (await currentUrl(info.id)) ?? "";
    if (/\/i\/flow\/login|\/login|\/signup/i.test(url)) {
      return { ok: false, needsLogin: true, previewUrl: await getPreviewUrl(info.id, false).catch(() => undefined), error: "Not signed in to X on the cloud computer." };
    }

    const page = await readPage(info.id);
    const text = page?.text ?? "";
    if (/this account doesn.t exist|account suspended/i.test(text)) {
      return { ok: false, error: `@${handle} doesn't exist or is suspended.` };
    }
    if (/sign in to x|join x today|create account/i.test(text) && !page?.url?.includes("/messages")) {
      return { ok: false, needsLogin: true, previewUrl: await getPreviewUrl(info.id, false).catch(() => undefined), error: "Not signed in to X on the cloud computer." };
    }

    let dmSelector = await findDmButton(info.id);
    if (!dmSelector) {
      // X sometimes needs a moment; one re-check before calling it "closed".
      await sleep(2_000);
      dmSelector = await findDmButton(info.id);
      if (!dmSelector) {
        return { ok: false, error: `@${handle} doesn't accept DMs from this account (their DMs are closed).` };
      }
    }

    if (!(await clickElement(info.id, dmSelector))) {
      return { ok: false, error: "Could not open the direct-message box on X." };
    }
    if (!(await waitForSelector(info.id, COMPOSER, 15_000))) {
      return { ok: false, error: "The DM composer did not open." };
    }

    const composer = await elementInfo(info.id, COMPOSER);
    if (!composer.found) return { ok: false, error: "The DM composer did not open." };

    // Type as a real keystroke stream into the focused composer (no newlines: Enter would send).
    if (!(await clickElement(info.id, COMPOSER))) return { ok: false, error: "Could not focus the DM box." };
    await act(info.id, { type: "type", text: message });
    await sleep(800);

    const typed = await elementInfo(info.id, COMPOSER);
    const head = message.slice(0, 24);
    if (!typed.text || !normalize(typed.text).includes(normalize(head))) {
      return { ok: false, error: "The message did not appear in X's composer — send cancelled." };
    }

    if (process.env.X_DM_DRY_RUN === "1") {
      return { ok: true, staged: true };
    }

    if (!(await clickElement(info.id, SEND_BUTTON))) {
      return { ok: false, error: "Could not find X's Send button — nothing was sent." };
    }
    await sleep(2_500);

    const after = await readPage(info.id);
    const afterText = normalize(after?.text ?? "");
    const composerAfter = await elementInfo(info.id, COMPOSER);
    const composerCleared = !composerAfter.found || !normalize(composerAfter.text ?? "").includes(normalize(head));
    // X may not echo the text in the DOM immediately; a cleared composer is enough evidence.
    if (!afterText.includes(normalize(head)) && !composerCleared) {
      return { ok: false, error: "X did not confirm the DM was sent. Check the conversation in the live preview." };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "The cloud computer failed while sending." };
  }
}
