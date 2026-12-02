"use client";

import { useMemo, useRef, useState } from "react";
import { ButtonIcon } from "@/components/button-icon";

const tools = [
  { label: "Bold", icon: "bold", command: "bold", value: undefined },
  { label: "Italic", icon: "italic", command: "italic", value: undefined },
  { label: "Underline", icon: "underline", command: "underline", value: undefined },
  { label: "Bullet list", icon: "bullet-list", command: "insertUnorderedList", value: undefined },
  { label: "Quote", icon: "quote", command: "formatBlock", value: "blockquote" },
] as const;

export function ContactCommentEditor({ initialHtml, id, readOnly = false, placeholder = "Enter comment..." }: {
  initialHtml: string;
  id?: string;
  readOnly?: boolean;
  placeholder?: string;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(initialHtml);
  const markup = useMemo(() => ({ __html: initialHtml }), [initialHtml]);

  function apply(command: string, value?: string) {
    editor.current?.focus();
    document.execCommand(command, false, value);
    if (editor.current) setHtml(editor.current.innerHTML);
  }

  function addLink() {
    const address = window.prompt("Enter URL")?.trim();
    if (!address) return;
    if (!/^https?:\/\//i.test(address)) {
      window.alert("Links must start with http:// or https://");
      return;
    }
    apply("createLink", address);
  }

  return (
    <div className="contact-comment-editor">
      {!readOnly && (
        <div className="contact-comment-toolbar" role="group" aria-label="Comment formatting" onMouseDown={(event) => event.preventDefault()}>
          {tools.map(({ label, icon, command, value }) => (
            <button key={command} className="contact-list-icon" type="button" title={label} aria-label={label} onClick={() => apply(command, value)}>
              <ButtonIcon kind={icon} />
            </button>
          ))}
          <button className="contact-list-icon" type="button" title="Link" aria-label="Link" onClick={addLink}>
            <ButtonIcon kind="link" />
          </button>
        </div>
      )}
      <div
        id={id}
        ref={editor}
        className="contact-comment-content"
        role="textbox"
        aria-label="Comments"
        aria-multiline="true"
        aria-readonly={readOnly}
        tabIndex={0}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        dangerouslySetInnerHTML={markup}
        onInput={(event) => setHtml(event.currentTarget.innerHTML)}
        onPaste={(event) => {
          if (readOnly) return;
          event.preventDefault();
          apply("insertText", event.clipboardData.getData("text/plain"));
        }}
        onDrop={(event) => event.preventDefault()}
      />
      {!readOnly && <input type="hidden" name="comment" value={html} />}
    </div>
  );
}
