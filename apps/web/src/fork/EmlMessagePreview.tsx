import { useGT } from "gt-react";
import { lazy, Suspense } from "react";

import { FileSurfaceLoading } from "~/components/files/fileSurfaceChrome";
import { formatBytes } from "~/lib/formatBytes";
import { parseEml } from "./emlMessage";

const DocumentPages = lazy(() => import("~/components/files/DocumentPages"));

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );

/** Fork-only: a saved email (.eml) shown as the message, inside the same sandbox as Office files. */
export function EmlMessagePreview(props: { readonly name: string; readonly text: string }) {
  const gt = useGT();
  const message = parseEml(props.text);
  const rows = [
    [gt({ context: "email header" })`From`, message.headers.from],
    [gt({ context: "email header" })`To`, message.headers.to],
    [gt({ context: "email header" })`Cc`, message.headers.cc],
    [gt({ context: "email header" })`Date`, message.headers.date],
  ].filter(([, value]) => value);
  const html = [
    `<h2>${escapeHtml(message.headers.subject || gt`(no subject)`)}</h2>`,
    rows.length
      ? `<table><tbody>${rows.map(([label, value]) => `<tr><th>${escapeHtml(label ?? "")}</th><td>${escapeHtml(value ?? "")}</td></tr>`).join("")}</tbody></table>`
      : "",
    message.attachments.length
      ? `<p><strong>${escapeHtml(gt`Attachments`)}</strong></p><ul>${message.attachments.map((attachment) => `<li>${escapeHtml(attachment.name)} <span>(${escapeHtml(attachment.mimeType)}, ${formatBytes(attachment.size)})</span></li>`).join("")}</ul>`
      : "",
    "<hr>",
    message.body === null
      ? `<p>${escapeHtml(gt`This email has no readable text.`)}</p>`
      : message.body.kind === "html"
        ? message.body.content
        : `<pre>${escapeHtml(message.body.content)}</pre>`,
  ].join("");
  return (
    <Suspense fallback={<FileSurfaceLoading />}>
      <DocumentPages html={html} name={props.name} details={gt`Email message`} />
    </Suspense>
  );
}
