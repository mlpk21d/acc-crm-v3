export type ContactFilters = {
  search: string;
  company: string;
  location: string;
  region: string;
  type: string;
  status: string;
  contacted: "" | "yes" | "no";
  from: string;
  to: string;
};

const filterParams = {
  search: "q",
  company: "company",
  location: "location",
  region: "region",
  type: "type",
  status: "status",
  contacted: "contacted",
  from: "from",
  to: "to",
} as const;

type SearchParams = Record<string, string | string[] | undefined>;

function dateValue(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

export function parseContactFilters(params: SearchParams): ContactFilters {
  const value = (key: string) => typeof params[key] === "string" ? params[key].trim().slice(0, 100) : "";
  const company = value("company");
  const contacted = value("contacted");

  return {
    search: company ? "" : value("q"),
    company,
    location: value("location"),
    region: value("region"),
    type: value("type"),
    status: value("status"),
    contacted: contacted === "yes" || contacted === "no" ? contacted : "",
    from: dateValue(value("from")),
    to: dateValue(value("to")),
  };
}

export function contactsUrl(filters: ContactFilters, page = 1) {
  const params = new URLSearchParams();
  for (const [key, param] of Object.entries(filterParams)) {
    const value = filters[key as keyof ContactFilters];
    if (value) params.set(param, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? "/contacts?" + query : "/contacts";
}
