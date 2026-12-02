import assert from "node:assert/strict";
import test from "node:test";

import { contactCommentHtml, sanitizeContactComment } from "../src/features/contacts/comment-html.ts";

test("legacy plain-text comments preserve newlines and literal characters", () => {
  assert.equal(contactCommentHtml("A & B\n2 < 3"), "A &amp; B<br />2 &lt; 3");
  const stored = sanitizeContactComment("A &amp; B");
  assert.equal(contactCommentHtml(stored), "<div>A &amp; B</div>");
});

test("the comment editor keeps supported formatting and drops executable content", () => {
  const value = '<strong>Note</strong><script>bad()</script><img src=x onerror=bad()><a href="javascript:bad()">unsafe</a><a href="https://example.com" onclick="bad()">link</a>';
  assert.equal(sanitizeContactComment(value), '<strong>Note</strong><a>unsafe</a><a href="https://example.com">link</a>');
  assert.equal(sanitizeContactComment("<div><br></div>"), "");
});
