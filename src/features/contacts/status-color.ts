// Standard Contact Status colors from the live CRM.
const standardColors = new Map(Object.entries({
  client: "#f3f4f6",
  "follow up": "#fef9c3",
  "info sent": "#cffafe",
  interested: "#dcfce7",
  "meeting scheduled": "#ccfbf1",
  "not interested": "#fee2e2",
  "quote pending": "#e0e7ff",
  quoted: "#ede9fe",
  voicemail: "#ffedd5",
  flagged: "#fbf7bf",
  "bot created": "#a4c8bc",
  "web lead": "#e5e7eb",
  "social media": "#ddedf2",
  "sent to cody": "#95ffca",
  "sent to josh": "#9dceff",
}));

function standardColor(status: string | null) {
  return standardColors.get(status?.trim().toLowerCase().replace(/[_\s-]+/g, " ") ?? "");
}

export function contactStatusColor(status: string | null, label: string | null, configured: string | null): string | undefined {
  if (!status?.trim()) return undefined;
  const fallback = standardColor(label) ?? standardColor(status);
  const color = configured?.toLowerCase();

  if (!color || !/^#[\da-f]{6}$/.test(color)) return fallback;
  // Imported statuses start with the Settings neutral gray.
  if (color === "#e5e7eb") return fallback ?? color;
  return color;
}


// Choose the foreground with greater contrast against a configured background.
export function contactStatusNeedsLightText(color: string): boolean {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2] < 0.179;
}
