import sanitizeHtml from "sanitize-html";

const commentTags = ["p", "div", "br", "b", "strong", "i", "em", "u", "ul", "li", "blockquote", "a"];

export function contactCommentHtml(value: string | null): string {
  if (!value?.trim()) return "";
  // Older V3 records may contain plain text with line breaks.
  const html = /<[a-z][^>]*>/i.test(value)
    ? value
    : value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");
  return sanitizeContactComment(html);
}

export function sanitizeContactComment(html: string): string {
  const cleaned = sanitizeHtml(html, {
    allowedTags: commentTags,
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: false,
  }).trim();
  const text = sanitizeHtml(cleaned, { allowedTags: [], allowedAttributes: {} });
  if (!text.replace(/&nbsp;|\u00a0/g, " ").trim()) return "";
  return /<[a-z][^>]*>/i.test(cleaned) ? cleaned : `<div>${cleaned}</div>`;
}
