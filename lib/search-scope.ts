export const SEARCH_SCOPE_VALUES = ["all", "individual", "company", "enterprise"] as const;

export type SearchScope = (typeof SEARCH_SCOPE_VALUES)[number];

export function parseSearchScope(value: unknown): SearchScope {
  if (value === "individual" || value === "company" || value === "enterprise" || value === "all") {
    return value;
  }
  return "all";
}

export type SearchScopeMeta = {
  value: SearchScope;
  label: string;
  shortLabel: string;
  description: string;
};

export const SEARCH_SCOPES: SearchScopeMeta[] = [
  {
    value: "all",
    label: "All audiences",
    shortLabel: "All",
    description: "Auto-match individuals, teams, or companies based on your business profile.",
  },
  {
    value: "individual",
    label: "Individuals",
    shortLabel: "Individuals",
    description: "Solo users, creators & consumers seeking personal tools or quick fixes.",
  },
  {
    value: "company",
    label: "Companies",
    shortLabel: "Companies",
    description: "Founders, owners & SMB teams looking for ROI and workflow upgrades.",
  },
  {
    value: "enterprise",
    label: "Enterprise",
    shortLabel: "Enterprise",
    description: "VPs, CTOs & multi-team orgs evaluating scale, security & migrations.",
  },
];

export const SEARCH_SCOPE_MAP: Record<SearchScope, SearchScopeMeta> = {
  all: SEARCH_SCOPES[0],
  individual: SEARCH_SCOPES[1],
  company: SEARCH_SCOPES[2],
  enterprise: SEARCH_SCOPES[3],
};
