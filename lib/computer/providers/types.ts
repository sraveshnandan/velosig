export type ComputerState = "creating" | "running" | "stopping" | "stopped" | "archived" | "error" | (string & {});
export type ComputerInfo = { id: string; state: ComputerState };
export type ScreenshotResult = { image: string; mime: string };

export type PageLink = { url: string; text: string };
export type PageItem = {
  kind: "post" | "comment";
  url: string;
  author: string | null;
  authorUrl: string | null;
  name: string | null;
  time: string | null;
  text: string;
  /** Avatar URL read from the loaded DOM (already-downloaded <img>), never invented. */
  authorImageUrl?: string | null;
  /** First post-attached image URL already present in the loaded DOM, when exposed. */
  postImageUrl?: string | null;
};
export type PageText = { url: string | null; title: string | null; text: string; links: PageLink[]; items: PageItem[] };

export type ComputerAction =
  | { type: "screenshot" }
  | { type: "click"; x: number; y: number; button?: "left" | "right" | "middle"; double?: boolean }
  | { type: "move"; x: number; y: number }
  | { type: "scroll"; x: number; y: number; direction: "up" | "down" | "left" | "right"; amount: number }
  | { type: "type"; text: string }
  | { type: "key"; key: string; modifiers?: string[] }
  | { type: "hotkey"; keys: string }
  | { type: "exec"; command: string; timeout?: number };

export class ComputerError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly userMessage: string
  ) {
    super(message);
    this.name = "ComputerError";
  }
  get isQuota() {
    return this.status === 402 || this.status === 403;
  }
}

export interface ComputerProvider {
  readonly name: string;
  configured(): boolean;
  getOrStartComputer(userId: string | number, opts?: { waitMs?: number }): Promise<ComputerInfo>;
  getState(id: string): Promise<ComputerState>;
  stop(id: string): Promise<void>;
  disconnect(id: string): Promise<void>;
  getPreviewUrl(id: string, viewOnly: boolean, opts?: { fresh?: boolean }): Promise<string>;
  act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T>;
  screenshot(id: string): Promise<ScreenshotResult>;
  exec(id: string, command: string, timeout?: number): Promise<{ exitCode: number; output: string }>;
}

export type ProviderName = "cloudhike" | "e2b" | "daytona" | "local-docker";
