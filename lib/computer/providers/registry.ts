import "server-only";

import { CloudHikeProvider } from "./cloudhike";
import { DaytonaProvider } from "./daytona";
import { E2BProvider } from "./e2b";
import { LocalDockerProvider } from "./local-docker";
import type { ComputerProvider, ProviderName } from "./types";

const providers: Record<ProviderName, () => ComputerProvider> = {
  cloudhike: () => new CloudHikeProvider(),
  e2b: () => new E2BProvider(),
  daytona: () => new DaytonaProvider,
  "local-docker": () => new LocalDockerProvider(),
};

export function isProviderName(value: string | undefined): value is ProviderName {
  return value === "cloudhike" || value === "e2b" || value === "daytona" || value === "local-docker";
}

/** Resolves the active computer provider from COMPUTER_PROVIDER (defaults to "cloudhike"). */
export function resolveProvider(): ComputerProvider {
  const name = isProviderName(process.env.COMPUTER_PROVIDER) ? process.env.COMPUTER_PROVIDER : "cloudhike";
  return providers[name]();
}

export function listProviders(): ProviderName[] {
  return ["cloudhike", "e2b", "daytona", "local-docker"];
}

export function providerConfigured(name: ProviderName): boolean {
  const provider = providers[name]();
  return provider.configured();
}

export function activeProviderName(): ProviderName {
  return isProviderName(process.env.COMPUTER_PROVIDER) ? process.env.COMPUTER_PROVIDER : "cloudhike";
}
