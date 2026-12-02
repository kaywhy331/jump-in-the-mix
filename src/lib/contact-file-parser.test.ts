import { describe, expect, it } from "vitest";
import { parseContactFile } from "./contact-file-parser";

const csv = 'Name,Email,Notes\r\n"Zoë Example",zoe@example.test,"Met, then called\nFollow up"';
const vcard = "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Zoë Example\r\nEMAIL:zoe@example.test\r\nEND:VCARD";
const unsupportedMessage = "This file is not supported. Choose a CSV or vCard file (.csv, .vcf, or .vcard).";

describe("Contact file validation before parsing", () => {
  it.each(["contacts.png", "contacts.bin", "contacts.pdf", "contacts.xlsx", "contacts.csv.exe", "contacts.txt", "contacts"])("rejects unsupported filename %s even with readable contents", (name) => {
    expect(() => parseContactFile(csv, name)).toThrow(unsupportedMessage);
  });

  it("does not let embedded vCards bypass the supported filename check", () => {
    expect(() => parseContactFile(vcard, "contacts.png")).toThrow(unsupportedMessage);
  });

  it.each([
    ["PNG", new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13])],
    ["binary", new Uint8Array([0, 1, 2, 10, 65, 10, 66])],
    ["ZIP", new Uint8Array([80, 75, 3, 4, 10, 65, 10, 66])],
    ["invalid UTF-8", new Uint8Array([255, 254, 10, 255, 254])],
    ["PDF", new TextEncoder().encode("%PDF-1.7\nSynthetic document\n%%EOF")]
  ])("rejects %s contents renamed to each supported extension", (_kind, bytes) => {
    for (const extension of ["csv", "vcf", "vcard"]) {
      expect(() => parseContactFile(new TextDecoder().decode(bytes), `contacts.${extension}`)).toThrow(unsupportedMessage);
    }
  });

  it.each(["csv", "CSV"])("keeps quoted Unicode CSV, CRLF and embedded newlines in .%s", (extension) => {
    const result = parseContactFile(`\uFEFF${csv}`, `contacts.${extension}`);
    expect(result.source).toBe("CSV");
    expect(result.rows).toEqual([{ Name: "Zoë Example", Email: "zoe@example.test", Notes: "Met, then called\nFollow up" }]);
  });

  it.each(["\t", ";"])("keeps %j separated CSV exports", (delimiter) => {
    const result = parseContactFile(`Name${delimiter}Email\nSynthetic Example${delimiter}synthetic@example.test`, "contacts.csv");
    expect(result.rows).toEqual([{ Name: "Synthetic Example", Email: "synthetic@example.test" }]);
  });

  it("keeps one-column CSV exports", () => {
    expect(parseContactFile("Name\nSynthetic Example", "contacts.csv").rows).toEqual([{ Name: "Synthetic Example" }]);
  });

  it.each(["vcf", "VCF", "vcard", "VCARD"])("keeps .%s contact cards", (extension) => {
    const result = parseContactFile(vcard, `contacts.${extension}`);
    expect(result.source).toBe("VCF");
    expect(result.rows[0]).toMatchObject({ "Display Name": "Zoë Example", "Email 1": "zoe@example.test" });
  });

  it("keeps existing vCard content detection within supported files", () => {
    expect(parseContactFile(vcard, "contacts.csv").source).toBe("VCF");
  });

  it("keeps actionable malformed supported-file errors", () => {
    expect(() => parseContactFile("", "contacts.csv")).toThrow("header row");
    expect(() => parseContactFile('Name\n"Unclosed', "contacts.csv")).toThrow("unclosed quoted value");
    expect(() => parseContactFile("not a contact card", "contacts.vcf")).toThrow("No valid vCard records");
  });
});
