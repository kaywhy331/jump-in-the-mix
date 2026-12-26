import { hasUnexpectedPhoneText, isValidEmail, normalizeEmail, normalizePhone } from "@/lib/contact-input";
import { CONTACT_NAME_MAX_LENGTH, contactNamesOverLimit, importNameTooLongMessage } from "@/lib/field-validation";
import { cleanImportValue, normalizedImportText, stableImportHash, stableKey } from "@/lib/contact-import-shared";
import type {
  ImportAddress,
  ImportColumnMapping,
  ImportContactRecord,
  ImportCustomFieldOption,
  ImportDateTypeOption,
  ImportField,
  ImportJumpDate,
  ImportMappingTarget,
  ImportRecurrence,
  ParsedImportTable,
  PreparedImportRow
} from "@/lib/contact-import-types";

/** Two full name parts and the separating space must survive preview, HTTP and saving. */
export const IMPORT_DISPLAY_NAME_MAX_LENGTH = 2 * CONTACT_NAME_MAX_LENGTH + 1;

export function importContactNameErrors(record: Pick<ImportContactRecord, "firstName" | "lastName" | "company" | "displayName">): string[] {
  const errors = contactNamesOverLimit(record).map(importNameTooLongMessage);
  if ((record.displayName ?? "").trim().length > IMPORT_DISPLAY_NAME_MAX_LENGTH) {
    errors.push(`The full name is longer than ${IMPORT_DISPLAY_NAME_MAX_LENGTH} characters. Shorten it in the file, then import this row again.`);
  }
  return errors;
}

export function encodeMappingTarget(target: ImportMappingTarget): string {
  if (target.kind === "IGNORE") return "ignore";
  if (target.kind === "FIELD") return `field:${target.field}`;
  if (target.kind === "CUSTOM") return `custom:${target.definitionId}`;
  if (target.dateTypeId) return `date-id:${target.dateTypeId}:${target.recurrence}`;
  return `date-new:${encodeURIComponent(target.dateTypeName ?? "Imported Date")}:${target.recurrence}`;
}

export function decodeMappingTarget(value: string): ImportMappingTarget {
  if (!value || value === "ignore") return { kind: "IGNORE" };
  const [kind, identifier, recurrence] = value.split(":");
  if (kind === "field") return { kind: "FIELD", field: identifier as ImportField };
  if (kind === "custom") return { kind: "CUSTOM", definitionId: identifier };
  if (kind === "date-id") return { kind: "DATE", dateTypeId: identifier, dateTypeName: null, recurrence: recurrence as ImportRecurrence };
  if (kind === "date-new") {
    return { kind: "DATE", dateTypeId: null, dateTypeName: decodeURIComponent(identifier || "Imported Date"), recurrence: recurrence as ImportRecurrence };
  }
  return { kind: "IGNORE" };
}

// Header guesses run on `normalizedImportText` output: lower case, punctuation collapsed to
// single spaces ("E-mail 1 - Value" → "e mail 1 value"). Google, Outlook and hand-made sheets
// qualify the same few words; fax, pager and switchboard columns must stay unmapped.
const EMAIL_HEADER = /^(?:(?:work|home|business|personal|primary|main|other) )?e ?mail(?: address)?(?: \d+)?(?: (?:address|value))?$/;
const PHONE_HEADER = /^(?:(?:mobile|cell|home|work|business|main|primary|other) )?(?:phone|telephone|tel|mobile|cell)(?: number)?(?: \d+)?(?: value)?$/;
const SIBLING_LABEL_HEADER = /^(.+) (?:type|label)$/;
const HEADER_QUALIFIER = /^(mobile|cell|home|work|business|main|primary|other|personal)\b/;
const QUALIFIER_LABELS: Record<string, string> = { mobile: "Mobile", cell: "Mobile", home: "Home", work: "Work", business: "Business", main: "Main", primary: "Primary", other: "Other", personal: "Personal" };

/**
 * "E-mail 1 - Type", "Phone 1 - Label" or "Organization 1 - Type" describes a sibling column
 * with the same prefix ("E-mail 1 - Value", "Phone", "Organization 1 - Name"); it is never a
 * value itself. A lone "Roof Type" column has no sibling and is left to the other rules.
 */
function labelsSiblingColumn(normalized: string, normalizedHeaders: Set<string>): boolean {
  const match = SIBLING_LABEL_HEADER.exec(normalized);
  if (!match) return false;
  const prefix = match[1];
  for (const header of normalizedHeaders) {
    if (header !== normalized && (header === prefix || header.startsWith(`${prefix} `))) return true;
  }
  return false;
}

/**
 * The label for a phone, email or address column: a sibling "Label" / "- Label" / "- Type"
 * column (Google marks the primary one "* Mobile"), otherwise the qualifier in the header
 * itself ("Mobile Phone" → "Mobile"). A plain "Email" or "Phone" column stays unlabeled.
 */
function importLabel(raw: Record<string, string>, header: string, type: "email" | "phone" | "address"): string | null {
  const base = header.replace(/\s*-\s*value\s*$/i, "").replace(/\s+value\s*$/i, "");
  for (const sibling of [`${header} Label`, `${base} - Label`, `${base} - Type`, `${base} Label`, `${base} Type`]) {
    const label = cleanImportValue(raw[sibling]).replace(/^\*\s*/, "").trim();
    if (label) return label;
  }
  if (type === "address") return null;
  const qualifier = HEADER_QUALIFIER.exec(normalizedImportText(header))?.[1];
  return qualifier ? QUALIFIER_LABELS[qualifier] : null;
}

function dateHeaderName(header: string): string {
  return header
    .replace(/[_-]+/g, " ")
    .replace(/\b(date|dt)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase()) || "Imported Date";
}

export function guessImportMappings(
  headers: string[],
  dateTypes: ImportDateTypeOption[],
  customFields: ImportCustomFieldOption[]
): ImportColumnMapping {
  const result: ImportColumnMapping = {};
  const dateTypeBySlug = new Map(
    dateTypes.flatMap((type) => [
      [stableKey(type.slug || type.name), type] as const,
      [stableKey(type.name), type] as const
    ])
  );
  const customByKey = new Map(
    customFields.flatMap((field) => [
      [stableKey(field.key), field] as const,
      [stableKey(field.name), field] as const
    ])
  );

  const normalizedHeaders = new Set(headers.map(normalizedImportText));

  for (const header of headers) {
    const normalized = normalizedImportText(header);
    const compact = normalized.replace(/\s+/g, "");
    const customField = customByKey.get(stableKey(header));
    let target: ImportMappingTarget = { kind: "IGNORE" };

    if (!customField && labelsSiblingColumn(normalized, normalizedHeaders)) target = { kind: "IGNORE" };
    else if (/^(first|given)(name)?$/.test(compact) || normalized === "given name") target = { kind: "FIELD", field: "firstName" };
    else if (/^(last|family|surname)(name)?$/.test(compact) || normalized === "family name") target = { kind: "FIELD", field: "lastName" };
    else if (["name", "full name", "display name", "contact name"].includes(normalized)) target = { kind: "FIELD", field: "displayName" };
    else if (/company|organization|organisation|employer/.test(normalized) && !/\b(?:phone|telephone|tel|fax)\b/.test(normalized)) target = { kind: "FIELD", field: "company" };
    else if (EMAIL_HEADER.test(normalized) && !/label|type/.test(normalized)) target = { kind: "FIELD", field: "email" };
    else if (PHONE_HEADER.test(normalized) && !/label|type/.test(normalized)) target = { kind: "FIELD", field: "phone" };
    else if ((/^address( \d+)?$/.test(normalized) || normalized === "mailing address") && !/label|type/.test(normalized)) target = { kind: "FIELD", field: "address" };
    else if (/address 1|street 1|street address|address line 1/.test(normalized) && !/label|type/.test(normalized)) target = { kind: "FIELD", field: "street1" };
    else if (/address 2|street 2|address line 2|suite|unit/.test(normalized) && !/label|type/.test(normalized)) target = { kind: "FIELD", field: "street2" };
    else if (/^city$|locality/.test(normalized)) target = { kind: "FIELD", field: "city" };
    else if (/^state$|province|region/.test(normalized)) target = { kind: "FIELD", field: "state" };
    else if (/zip|postal/.test(normalized)) target = { kind: "FIELD", field: "postalCode" };
    else if (/^country$/.test(normalized)) target = { kind: "FIELD", field: "country" };
    else if (/note|comments|context/.test(normalized)) target = { kind: "FIELD", field: "publicNotes" };
    else {
      if (customField) target = { kind: "CUSTOM", definitionId: customField.id };
      else {
        const isBirthday = /birthday|birth date|bday|date of birth|dob/.test(normalized);
        const isAnniversary = /anniversary/.test(normalized);
        const isDateLike = isBirthday || isAnniversary || /date|renewal|closing|appointment|event|follow up|followup|contract/.test(normalized);
        if (isDateLike) {
          const desiredName = isBirthday ? "Birthday" : isAnniversary ? "Anniversary" : dateHeaderName(header);
          const existing = dateTypeBySlug.get(stableKey(desiredName));
          target = {
            kind: "DATE",
            dateTypeId: existing?.id ?? null,
            dateTypeName: existing ? null : desiredName,
            recurrence: isBirthday || isAnniversary ? "YEARLY" : "NONE"
          };
        }
      }
    }
    result[header] = encodeMappingTarget(target);
  }
  return result;
}

/** Several values in one cell: Google's " ::: ", pipes and newlines; emails also split on commas. */
function splitMultiValue(value: string, type: "email" | "phone"): string[] {
  if (!value.trim()) return [];
  const separator = type === "email" ? /\s*:::\s*|[|\n,]+/ : /\s*:::\s*|[|\n]+/;
  return value.split(separator).map((part) => part.trim()).filter(Boolean);
}

export const NO_CONTACT_METHOD_WARNING = "This Contact has no email or phone number.";

/** Rows that would be created with no way to reach the person, read from the row warnings. */
export function countRowsWithoutContactMethod(rows: PreparedImportRow[]): number {
  return rows.filter((row) => row.warnings.includes(NO_CONTACT_METHOD_WARNING)).length;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

export type ImportDateOrder = "MDY" | "DMY";

const numericDate = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{2}|\d{4}))?$/;
const monthNames = "january february march april may june july august september october november december".split(" ");

// Keep the calendar day in the file, even when an exported timestamp has an offset.
export function parseImportDate(value: string, order: ImportDateOrder = "MDY"): { dateValue: string | null; month: number; day: number } | null {
  const raw = value.trim();
  function date(year: number | null, month: number, day: number) {
    if (!isValidCalendarDate(year ?? 2000, month, day)) return null;
    const dateValue = year === null ? null : [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
    return { dateValue, month, day };
  }

  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?)?$/i)
    ?? raw.match(/^(\d{4})(\d{2})(\d{2})$/)
    ?? raw.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (iso) return date(+iso[1], +iso[2], +iso[3]);
  const recurring = raw.match(/^--(\d{2})-?(\d{2})$/);
  if (recurring) return date(null, +recurring[1], +recurring[2]);

  const numeric = raw.match(numericDate);
  if (numeric) {
    const [, first, , second, year] = numeric;
    // The selected order only resolves ambiguity. A day above 12 identifies itself.
    const dayFirst = +first > 12 || (+second <= 12 && order === "DMY");
    const fullYear = !year ? null : year.length === 4 ? +year : +year + (+year >= 50 ? 1900 : 2000);
    return date(fullYear, +(dayFirst ? second : first), +(dayFirst ? first : second));
  }
  // Avoid Date.parse's permissive suffix handling and silent month rollover.
  const named = raw.toLowerCase().match(/^(?:([a-z]+)\s+(\d{1,2})|(\d{1,2})\s+([a-z]+)),?\s+(\d{4})$/);
  if (!named) return null;
  const name = named[1] || named[4];
  const month = monthNames.findIndex(m => m === name || m.slice(0, 3) === name) + 1;
  return date(+named[5], month, +(named[2] || named[3]));
}

export function importDateQuestions(table: ParsedImportTable, mapping: ImportColumnMapping) {
  return table.headers.flatMap(header => {
    if (decodeMappingTarget(mapping[header] ?? "ignore").kind !== "DATE") return [];
    for (const row of table.rows) {
      const sample = cleanImportValue(row[header]);
      if (!numericDate.test(sample)) continue;
      const mdy = parseImportDate(sample, "MDY");
      const dmy = parseImportDate(sample, "DMY");
      if (mdy && dmy && mdy.month !== dmy.month) {
        const format = ({ month, day }: NonNullable<typeof mdy>) => monthNames[month - 1].replace(/^./, c => c.toUpperCase()) + " " + day;
        return [{ header, sample, MDY: format(mdy), DMY: format(dmy) }];
      }
    }
    return [];
  });
}

function firstNonempty(values: string[]): string | null {
  return values.map(cleanImportValue).find(Boolean) ?? null;
}

export function buildImportRows(table: ParsedImportTable, mapping: ImportColumnMapping, groupIds: string[] = [], dateOrders: ReadonlyMap<string, ImportDateOrder> = new Map()): PreparedImportRow[] {
  return table.rows.map((raw, rowIndex) => {
    const firstNames: string[] = [];
    const lastNames: string[] = [];
    const displayNames: string[] = [];
    const companies: string[] = [];
    const notes: string[] = [];
    const emailValues: { value: string; label: string | null }[] = [];
    const phoneValues: { value: string; label: string | null }[] = [];
    const looseAddresses: { value: string; label: string | null }[] = [];
    const structured: Record<"street1" | "street2" | "city" | "state" | "postalCode" | "country", string[]> = {
      street1: [], street2: [], city: [], state: [], postalCode: [], country: []
    };
    const customFields = new Map<string, string>();
    const jumpDates: ImportJumpDate[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const header of table.headers) {
      const cell = cleanImportValue(raw[header]);
      if (!cell) continue;
      const target = decodeMappingTarget(mapping[header] ?? "ignore");
      if (target.kind === "FIELD") {
        if (target.field === "firstName") firstNames.push(cell);
        else if (target.field === "lastName") lastNames.push(cell);
        else if (target.field === "displayName") displayNames.push(cell);
        else if (target.field === "company") companies.push(cell);
        else if (target.field === "publicNotes") notes.push(cell);
        else if (target.field === "email") emailValues.push(...splitMultiValue(cell, "email").map((item) => ({ value: item, label: importLabel(raw, header, "email") })));
        else if (target.field === "phone") phoneValues.push(...splitMultiValue(cell, "phone").map((item) => ({ value: item, label: importLabel(raw, header, "phone") })));
        else if (target.field === "address") looseAddresses.push({ value: cell, label: importLabel(raw, header, "address") });
        else structured[target.field].push(cell);
      } else if (target.kind === "CUSTOM") customFields.set(target.definitionId, cell);
      else if (target.kind === "DATE") {
        // Outlook writes 0/0/00 for an empty date. Any other unreadable date is left out with a
        // warning; the person still imports.
        if (/^0{1,2}[/.-]0{1,2}[/.-]0{2,4}$/.test(cell)) continue;
        const parsed = parseImportDate(cell, dateOrders.get(header));
        if (!parsed) {
          warnings.push(`Column “${header}” has an unreadable date, so it was left out: ${cell}`);
          continue;
        }
        jumpDates.push({
          dateTypeId: target.dateTypeId,
          dateTypeName: target.dateTypeName,
          label: header,
          dateValue: parsed.dateValue,
          month: parsed.month,
          day: parsed.day,
          recurrence: target.recurrence
        });
      }
    }

    const emails = [...new Map(emailValues.map((item) => [normalizeEmail(item.value), item])).entries()].map(([normalized, item], index) => {
      if (!isValidEmail(normalized)) errors.push(`Check the email “${item.value}”. Use a format like name@example.com.`);
      return { value: item.value.trim(), label: item.label, isPrimary: index === 0 };
    });
    for (const { value } of phoneValues) {
      if (hasUnexpectedPhoneText(value)) errors.push(`Check the phone number “${value}”. Use digits and put any extension at the end.`);
    }
    const phones = [...new Map(phoneValues.map((item) => [normalizePhone(item.value) ?? item.value, item])).entries()].map(([, item], index) => {
      if (!normalizePhone(item.value)) errors.push(`Check the phone number “${item.value}”, including its area code.`);
      return { value: item.value.trim(), label: item.label, isPrimary: index === 0 };
    });

    const addresses: ImportAddress[] = looseAddresses.map((item, index) => ({
      label: item.label,
      street1: item.value,
      street2: null,
      city: null,
      state: null,
      postalCode: null,
      country: null,
      isPrimary: index === 0
    }));
    const structuredAddress = {
      label: null,
      street1: firstNonempty(structured.street1),
      street2: firstNonempty(structured.street2),
      city: firstNonempty(structured.city),
      state: firstNonempty(structured.state),
      postalCode: firstNonempty(structured.postalCode),
      country: firstNonempty(structured.country),
      isPrimary: addresses.length === 0
    };
    if (Object.entries(structuredAddress).some(([key, value]) => key !== "isPrimary" && Boolean(value))) addresses.unshift(structuredAddress);
    addresses.forEach((address, index) => { address.isPrimary = index === 0; });

    const firstName = firstNonempty(firstNames);
    const lastName = firstNonempty(lastNames);
    const importedDisplayName = firstNonempty(displayNames);
    const company = firstNonempty(companies);
    // The contact form's 120-character name cap (JITM-08 §2.50): a longer name is reported, never cut short.
    const displayName = importedDisplayName || [firstName, lastName].filter(Boolean).join(" ") || company || emails[0]?.value || phones[0]?.value || null;
    errors.push(...importContactNameErrors({ firstName, lastName, company, displayName }));
    if (!displayName) errors.push("Add a name, company, email, or phone number.");
    if (!emails.length && !phones.length) warnings.push(NO_CONTACT_METHOD_WARNING);

    const sourceRow = table.rowNumbers[rowIndex] ?? rowIndex + 1;
    return {
      record: {
        rowId: `row-${sourceRow}-${stableImportHash(JSON.stringify(raw))}`,
        sourceRow,
        source: table.source,
        firstName,
        lastName,
        displayName,
        company,
        publicNotes: notes.length ? notes.join("\n") : null,
        emails,
        phones,
        addresses,
        groupIds: [...new Set(groupIds.filter(Boolean))],
        customFields: [...customFields.entries()].map(([definitionId, value]) => ({ definitionId, value })),
        jumpDates
      },
      raw,
      errors: [...new Set(errors)],
      warnings: [...new Set(warnings)]
    };
  });
}
