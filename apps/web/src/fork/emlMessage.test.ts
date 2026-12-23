import { describe, expect, it } from "vite-plus/test";

import { isEmlPreviewFile, parseEml } from "./emlMessage";

const sample = [
  "From: =?utf-8?q?Jo=C3=A3o_Demo?= <joao@example.com>",
  "To: Ana <ana@example.com>",
  "Subject: =?utf-8?b?RmF0dXJhcyBkZSBxdWFscXVlcg==?=",
  " =?utf-8?b?IGZvcm5lY2Vkb3I=?=",
  "Date: Tue, 22 Dec 2026 15:00:00 +0000",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="==outer=="',
  "",
  "--==outer==",
  'Content-Type: multipart/related; boundary="==related=="',
  "",
  "--==related==",
  'Content-Type: multipart/alternative; boundary="==alt=="',
  "",
  "--==alt==",
  'Content-Type: text/plain; charset="utf-8"',
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "J=C3=A1 n=C3=A3o =",
  "falta nada.",
  "--==alt==",
  'Content-Type: text/html; charset="iso-8859-1"',
  "Content-Transfer-Encoding: quoted-printable",
  "",
  '<p>J=E1 n=E3o falta nada.</p><img src=3D"cid:logo@demo">',
  "--==alt==--",
  "--==related==",
  "Content-Type: image/png",
  "Content-ID: <logo@demo>",
  "Content-Transfer-Encoding: base64",
  "",
  "iVBORw0KGgo=",
  "--==related==--",
  "--==outer==",
  "Content-Type: application/pdf",
  "Content-Disposition: attachment; filename*=utf-8''fatura%20n%C2%BA1.pdf",
  "Content-Transfer-Encoding: base64",
  "",
  "JVBERi0xLjQK",
  "--==outer==--",
  "",
].join("\r\n");

describe("parseEml", () => {
  it("decodes headers, picks the HTML body and lists attachments", () => {
    const message = parseEml(sample);
    expect(message.headers.from).toBe("João Demo <joao@example.com>");
    expect(message.headers.subject).toBe("Faturas de qualquer fornecedor");
    expect(message.body?.kind).toBe("html");
    expect(message.body?.content).toContain("<p>Já não falta nada.</p>");
    expect(message.body?.content).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(message.attachments).toEqual([
      { name: "fatura nº1.pdf", mimeType: "application/pdf", size: 9 },
    ]);
  });

  it("joins soft line breaks in a plain-text body", () => {
    const message = parseEml(
      [
        "Subject: Teste",
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: quoted-printable",
        "",
        "Cegid Primavera ERP Evolution =C2=B7 vers=C3=A3o 2.6",
        "Boa tarde, a fatura fica dispon=C3=ADvel j=",
        "=C3=A1.",
      ].join("\n"),
    );
    expect(message.body).toEqual({
      kind: "text",
      content:
        "Cegid Primavera ERP Evolution · versão 2.6\nBoa tarde, a fatura fica disponível já.",
    });
    expect(message.attachments).toEqual([]);
  });

  it("matches only .eml files", () => {
    expect(isEmlPreviewFile("docs/email.EML")).toBe(true);
    expect(isEmlPreviewFile("docs/email.emlx")).toBe(false);
  });
});
