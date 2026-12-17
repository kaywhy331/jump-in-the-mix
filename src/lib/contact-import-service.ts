import { ContactImportInputError } from "@/lib/contact-import-errors";
import type { Prisma } from "@/generated/prisma/client";
import { isValidEmail, normalizeEmail, normalizePhone } from "@/lib/contact-input";
import { contactNameForImport, textSimilarity } from "@/lib/contact-import-report";
import { CONTACT_NAME_MAX_LENGTH } from "@/lib/field-validation";
import { IMPORT_DISPLAY_NAME_MAX_LENGTH, importContactNameErrors } from "@/lib/contact-import-mapping";
import { stableKey } from "@/lib/contact-import-shared";
import type {
  ImportCommitResult,
  ImportContactRecord,
  ImportJumpDate,
  ImportMatch,
  ImportMatchCandidate,
  ImportPhone,
  ImportResolution
} from "@/lib/contact-import-types";
import { canonicalPhoneKey, phoneLookupKeys, phoneRowKeys, workspacePhoneRegion } from "@/lib/phone-number";
import { prisma } from "@/lib/prisma";
import { lockWorkspaceImport } from "@/lib/access-lock";
import { lockImportJob, lockRunningImport, type ImportRowLease } from "@/lib/contact-import-lease";
import { placeNewContacts, shareEveryoneMixes } from "@/lib/new-contact-placement";
import { setStagesFromTagJoins } from "@/lib/mix-stage";

class ImportRowError extends ContactImportInputError {}

export type ContactImportUsage = {
  activeContacts: number;
  contactLimit: number;
  remainingContacts: number;
};

export type ImportMatchResponse = {
  matches: ImportMatch[];
  usage: ContactImportUsage;
};

export type ImportCommitItem = {
  record: ImportContactRecord;
  resolution: ImportResolution;
};

type MatchContact = {
  id: string;
  displayName: string;
  company: string | null;
  emails: { email: string; normalized: string; isPrimary: boolean }[];
  phones: { phone: string; normalized: string; isPrimary: boolean }[];
};

type ResolvedJumpDate = ImportJumpDate & {
  resolvedDateTypeId: string;
  createdInactiveType: string | null;
};

// Only Quick Add opts into the pre-existing device normalization. File imports
// reject long names; device contacts retain their previous storage limits.
type NamePolicy = "file" | "device";

function nameLimits(policy: NamePolicy = "file") {
  return policy === "device"
    ? { displayName: 240, company: 240 }
    : { displayName: IMPORT_DISPLAY_NAME_MAX_LENGTH, company: CONTACT_NAME_MAX_LENGTH };
}

function clean(value: string | null | undefined, maxLength = 2000): string | null {
  const normalized = (value ?? "").trim();
  return normalized ? normalized.slice(0, maxLength) : null;
}

function normalizedText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function primaryEmail(contact: MatchContact): string | null {
  return (contact.emails.find((item) => item.isPrimary) ?? contact.emails[0])?.email ?? null;
}

function primaryPhone(contact: MatchContact): string | null {
  return (contact.phones.find((item) => item.isPrimary) ?? contact.phones[0])?.phone ?? null;
}

function emailLocalPart(value: string): string {
  return normalizeEmail(value).split("@")[0] ?? "";
}

function phoneTail(value: string): string {
  return (normalizePhone(value) ?? "").replace(/\D/g, "").slice(-7);
}

async function loadWorkspaceContacts(workspaceId: string): Promise<MatchContact[]> {
  return prisma.contact.findMany({
    where: { workspaceId, archivedAt: null },
    select: {
      id: true,
      displayName: true,
      company: true,
      emails: { select: { email: true, normalized: true, isPrimary: true } },
      phones: { select: { phone: true, normalized: true, isPrimary: true } }
    },
    orderBy: { displayName: "asc" }
  });
}

export async function contactImportUsage(workspaceId: string): Promise<ContactImportUsage> {
  const activeContacts = await prisma.contact.count({ where: { workspaceId, archivedAt: null } });
  return { activeContacts, contactLimit: Number.MAX_SAFE_INTEGER, remainingContacts: Number.MAX_SAFE_INTEGER };
}

/** Both keys of every incoming phone: its canonical key and, for rows saved before the phone-key change, its old one. */
function incomingPhoneKeys(record: ImportContactRecord, region: string): string[] {
  return [...new Set(record.phones.flatMap((item) => phoneLookupKeys(item.value, region)))];
}

function exactReasons(record: ImportContactRecord, contact: MatchContact, region: string): string[] {
  const reasons: string[] = [];
  const incomingEmails = new Set(record.emails.map((item) => normalizeEmail(item.value)).filter(Boolean));
  const incomingPhones = new Set(incomingPhoneKeys(record, region));
  for (const email of contact.emails) {
    if (incomingEmails.has(email.normalized)) reasons.push(`Exact email · ${email.email}`);
  }
  for (const phone of contact.phones) {
    if (phoneRowKeys(phone, region).some((key) => incomingPhones.has(key))) reasons.push(`Exact phone · ${phone.phone}`);
  }
  return [...new Set(reasons)];
}

function hasPartialMethodOverlap(record: ImportContactRecord, contact: MatchContact): boolean {
  const emailParts = new Set(
    record.emails.map((item) => emailLocalPart(item.value)).filter((value) => value.length >= 4)
  );
  const phoneParts = new Set(
    record.phones.map((item) => phoneTail(item.value)).filter((value) => value.length === 7)
  );
  return contact.emails.some((item) => emailParts.has(emailLocalPart(item.email)))
    || contact.phones.some((item) => phoneParts.has(phoneTail(item.phone)));
}

function fuzzyReasons(record: ImportContactRecord, contact: MatchContact): string[] {
  if (!record.company || !contact.company || !hasPartialMethodOverlap(record, contact)) return [];
  const incomingName = record.displayName || [record.firstName, record.lastName].filter(Boolean).join(" ");
  const nameScore = textSimilarity(incomingName, contact.displayName);
  const companyScore = textSimilarity(record.company, contact.company);
  if (nameScore < 0.92 || companyScore < 0.92) return [];
  return [`Similar name and company · ${Math.round(Math.min(nameScore, companyScore) * 100)}%`];
}

function matchCandidate(
  contact: MatchContact,
  matchReasons: string[],
  confidence: "EXACT" | "FUZZY"
): ImportMatchCandidate {
  return {
    contactId: contact.id,
    displayName: contact.displayName,
    company: contact.company,
    primaryEmail: primaryEmail(contact),
    primaryPhone: primaryPhone(contact),
    matchReasons,
    confidence
  };
}

export async function findImportMatches(
  workspaceId: string,
  records: ImportContactRecord[]
): Promise<ImportMatchResponse> {
  if (records.length > 100) throw new ImportRowError("Analyze no more than 100 import rows per request.");
  const [contacts, usage, region] = await Promise.all([
    loadWorkspaceContacts(workspaceId),
    contactImportUsage(workspaceId),
    workspacePhoneRegion(prisma, workspaceId)
  ]);

  const matches: ImportMatch[] = records.map((record) => {
    const exact = contacts
      .map((contact) => ({ contact, reasons: exactReasons(record, contact, region) }))
      .filter((item) => item.reasons.length > 0)
      .map((item) => matchCandidate(item.contact, item.reasons, "EXACT"));
    if (exact.length === 1) return { rowId: record.rowId, kind: "EXACT", candidates: exact, recommendedAction: "MERGE" };
    if (exact.length > 1) return { rowId: record.rowId, kind: "AMBIGUOUS", candidates: exact, recommendedAction: "SKIP" };

    const fuzzy = contacts
      .map((contact) => ({ contact, reasons: fuzzyReasons(record, contact) }))
      .filter((item) => item.reasons.length > 0)
      .slice(0, 5)
      .map((item) => matchCandidate(item.contact, item.reasons, "FUZZY"));
    if (fuzzy.length) return { rowId: record.rowId, kind: "FUZZY", candidates: fuzzy, recommendedAction: "SKIP" };
    return { rowId: record.rowId, kind: "NONE", candidates: [], recommendedAction: "CREATE" };
  });
  return { matches, usage };
}

function validateCalendarDate(value: string): void {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw new ImportRowError(`Invalid saved date: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day) {
    throw new ImportRowError(`Invalid saved date: ${value}`);
  }
}

function validateImportRecord(record: ImportContactRecord, namePolicy: NamePolicy = "file"): void {
  if (!record.rowId || record.rowId.length > 160) throw new ImportRowError("The import row identifier is invalid.");
  if (!Number.isInteger(record.sourceRow) || record.sourceRow < 1) throw new ImportRowError("The source row number is invalid.");
  if (!record.displayName && !record.firstName && !record.lastName && !record.company && !record.emails.length && !record.phones.length) {
    throw new ImportRowError("Add a name, company, email, or phone number.");
  }
  // The contact form's 120-character name cap (JITM-08 §2.50), so a longer name fails its row instead of being cut short.
  if (namePolicy === "file") {
    const [nameError] = importContactNameErrors(record);
    if (nameError) throw new ImportRowError(nameError);
  }
  if (record.emails.length > 20 || record.phones.length > 20 || record.addresses.length > 20 || record.jumpDates.length > 30) {
    throw new ImportRowError("One import row contains too many repeated values.");
  }

  const emailKeys = record.emails.map((item) => normalizeEmail(item.value));
  if (new Set(emailKeys).size !== emailKeys.length) throw new ImportRowError("One import row contains the same email more than once.");
  if (record.emails.filter((item) => item.isPrimary).length > 1) throw new ImportRowError("Choose only one primary email per Contact.");
  for (const email of record.emails) if (!isValidEmail(email.value)) throw new ImportRowError(`Invalid email address: ${email.value}`);

  const phoneKeys = record.phones.map((item) => normalizePhone(item.value));
  if (phoneKeys.some((value) => !value)) throw new ImportRowError("One import row contains an invalid phone number.");
  if (new Set(phoneKeys).size !== phoneKeys.length) throw new ImportRowError("One import row contains the same phone more than once.");
  if (record.phones.filter((item) => item.isPrimary).length > 1) throw new ImportRowError("Choose only one primary phone per Contact.");
  if (record.addresses.filter((item) => item.isPrimary).length > 1) throw new ImportRowError("Choose only one primary address per Contact.");

  for (const jumpDate of record.jumpDates) {
    if (!jumpDate.dateTypeId && !jumpDate.dateTypeName?.trim()) throw new ImportRowError("Every imported saved date needs a type.");
    if (jumpDate.recurrence === "NONE" && !jumpDate.dateValue) throw new ImportRowError("A one-time saved date needs a full date.");
    if (jumpDate.dateValue) validateCalendarDate(jumpDate.dateValue);
    if (jumpDate.recurrence !== "NONE" && (!jumpDate.month || !jumpDate.day)) {
      throw new ImportRowError("A repeating saved date needs a month and day.");
    }
  }
}

/**
 * One row may hold the same number typed two ways ("(555) 123-4567" and "+1 555 123 4567"): they share
 * a canonical key, so they collapse into the first, which keeps a primary flag or label the other had.
 * A value repeated exactly, or an invalid one, is left for `validateImportRecord` to refuse as before.
 */
export function collapseImportPhones(record: ImportContactRecord, region: string): ImportContactRecord {
  const legacy = record.phones.map((item) => normalizePhone(item.value));
  if (legacy.some((key) => !key) || new Set(legacy).size !== legacy.length) return record;
  const byKey = new Map<string, ImportPhone>();
  for (const item of record.phones) {
    const key = canonicalPhoneKey(item.value, region);
    const first = byKey.get(key);
    if (!first) byKey.set(key, { ...item });
    else byKey.set(key, { ...first, label: first.label ?? item.label, isPrimary: first.isPrimary || item.isPrimary });
  }
  return byKey.size === record.phones.length ? record : { ...record, phones: [...byKey.values()] };
}

async function validateWorkspaceReferences(tx: Prisma.TransactionClient, workspaceId: string, record: ImportContactRecord): Promise<void> {
  const groupIds = [...new Set(record.groupIds)];
  const customFieldIds = [...new Set(record.customFields.map((item) => item.definitionId))];
  const [groups, customFields] = await Promise.all([
    groupIds.length
      ? tx.group.findMany({ where: { workspaceId, id: { in: groupIds } }, select: { id: true } })
      : [],
    customFieldIds.length
      ? tx.contactCustomFieldDefinition.findMany({ where: { workspaceId, id: { in: customFieldIds } }, select: { id: true } })
      : []
  ]);
  if (groups.length !== groupIds.length) throw new ImportRowError("One or more selected tags are unavailable.");
  if (customFields.length !== customFieldIds.length) throw new ImportRowError("One or more mapped custom fields are unavailable.");
}

async function assertNoMethodConflict(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  region: string,
  record: ImportContactRecord,
  targetContactId?: string
): Promise<void> {
  const emailKeys = [...new Set(record.emails.map((item) => normalizeEmail(item.value)).filter(Boolean))];
  const phoneKeys = incomingPhoneKeys(record, region);
  if (!emailKeys.length && !phoneKeys.length) return;

  const or: Prisma.ContactWhereInput[] = [];
  if (emailKeys.length) or.push({ emails: { some: { normalized: { in: emailKeys } } } });
  if (phoneKeys.length) or.push({ phones: { some: { normalized: { in: phoneKeys } } } });
  const conflicts = await tx.contact.findMany({
    where: {
      workspaceId,
      archivedAt: null,
      ...(targetContactId ? { id: { not: targetContactId } } : {}),
      OR: or
    },
    select: { displayName: true },
    take: 3
  });
  if (conflicts.length) {
    throw new ImportRowError(`Contact information already belongs to ${conflicts.map((item) => item.displayName).join(", ")}. Review the duplicate choice.`);
  }
}

function dateAtNoonUtc(value: string | null): Date | null {
  return value ? new Date(`${value}T12:00:00.000Z`) : null;
}

function appendImportedNotes(existing: string | null, incoming: string | null, source: string): string | null {
  const next = clean(incoming, 10_000);
  if (!next) return existing;
  if (!existing) return next;
  if (existing.includes(next)) return existing;
  const date = new Date().toISOString().slice(0, 10);
  return `${existing.trim()}\n\n[Imported ${source} ${date}]\n${next}`.slice(0, 20_000);
}

async function resolveJumpDates(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  jumpDates: ImportJumpDate[]
): Promise<ResolvedJumpDate[]> {
  const resolved: ResolvedJumpDate[] = [];
  const cache = new Map<string, { id: string; inactiveName: string | null }>();

  for (const jumpDate of jumpDates) {
    if (jumpDate.dateTypeId) {
      const available = await tx.dateType.findFirst({
        where: { id: jumpDate.dateTypeId, OR: [{ workspaceId }, { workspaceId: null, isSystem: true }] },
        select: { id: true }
      });
      if (!available) throw new ImportRowError("A mapped saved date type is no longer available.");
      resolved.push({ ...jumpDate, resolvedDateTypeId: available.id, createdInactiveType: null });
      continue;
    }

    const name = clean(jumpDate.dateTypeName, 100) ?? "Imported Date";
    const slug = stableKey(name) || "imported-date";
    const cached = cache.get(slug);
    if (cached) {
      resolved.push({ ...jumpDate, resolvedDateTypeId: cached.id, createdInactiveType: cached.inactiveName });
      continue;
    }

    let dateType = await tx.dateType.findFirst({
      where: { slug, OR: [{ workspaceId }, { workspaceId: null, isSystem: true }] },
      select: { id: true, isActive: true }
    });
    let inactiveName: string | null = null;
    if (!dateType) {
      dateType = await tx.dateType.upsert({
        where: { scopeKey_slug: { scopeKey: workspaceId, slug } },
        create: { workspaceId, scopeKey: workspaceId, name, slug, isSystem: false, isActive: true },
        update: {}, select: { id: true, isActive: true }
      });
    }
    cache.set(slug, { id: dateType.id, inactiveName });
    resolved.push({ ...jumpDate, resolvedDateTypeId: dateType.id, createdInactiveType: inactiveName });
  }
  return resolved;
}

function jumpDateKey(value: {
  dateTypeId: string;
  label?: string | null;
  dateValue?: Date | string | null;
  month?: number | null;
  day?: number | null;
  recurrence?: string;
}): string {
  const logicalDate = value.dateValue instanceof Date
    ? value.dateValue.toISOString().slice(0, 10)
    : value.dateValue?.slice(0, 10) ?? "";
  return [
    value.dateTypeId,
    normalizedText(value.label),
    logicalDate,
    value.month ?? "",
    value.day ?? "",
    value.recurrence ?? ""
  ].join("|");
}

function importedDateRows(
  resolvedDates: ResolvedJumpDate[],
  workspaceId: string,
  contactId: string,
  timezone: string
): Prisma.JumpDateCreateManyInput[] {
  const unique = new Map<string, Prisma.JumpDateCreateManyInput>();
  for (const item of resolvedDates) {
    const dateValue = dateAtNoonUtc(item.dateValue);
    if (item.recurrence === "NONE" && !dateValue) continue;
    const row: Prisma.JumpDateCreateManyInput = {
      workspaceId,
      contactId,
      dateTypeId: item.resolvedDateTypeId,
      dateValue,
      month: item.month,
      day: item.day,
      recurrence: item.recurrence,
      timezone,
      label: clean(item.label, 160),
      source: "CSV",
      isActive: true
    };
    unique.set(jumpDateKey(row), row);
  }
  return [...unique.values()];
}

async function queueReconciliation(tx: Prisma.TransactionClient, workspaceId: string, contactId: string): Promise<void> {
  await tx.job.create({ data: { workspaceId, task: "generate-jumps", payload: { contactId } } });
}

async function createImportedContact(tx: Prisma.TransactionClient, input: {
  workspaceId: string;
  actorUserId: string;
  timezone: string;
  region: string;
  record: ImportContactRecord;
  mixId?: string | null;
  namePolicy?: NamePolicy;
}): Promise<{ contactId: string; message: string }> {
  const { workspaceId, actorUserId, timezone, region, record } = input;
  const limits = nameLimits(input.namePolicy);
  await assertNoMethodConflict(tx, workspaceId, region, record);
  const resolvedDates = await resolveJumpDates(tx, workspaceId, record.jumpDates);
  const inactiveTypes = [...new Set(
    resolvedDates.map((item) => item.createdInactiveType).filter((value): value is string => Boolean(value))
  )];

  const contact = await tx.contact.create({
    data: {
      workspaceId,
      firstName: clean(record.firstName, CONTACT_NAME_MAX_LENGTH),
      lastName: clean(record.lastName, CONTACT_NAME_MAX_LENGTH),
      displayName: clean(record.displayName, limits.displayName) ?? contactNameForImport(record),
      company: clean(record.company, limits.company),
      publicNotes: clean(record.publicNotes, 20_000),
      source: "CSV",
      emails: record.emails.length ? {
        create: record.emails.map((item, index) => ({
          email: item.value.trim(),
          normalized: normalizeEmail(item.value),
          label: clean(item.label, 80),
          isPrimary: index === 0
        }))
      } : undefined,
      phones: record.phones.length ? {
        create: record.phones.map((item, index) => ({
          phone: item.value.trim(),
          normalized: canonicalPhoneKey(item.value, region),
          label: clean(item.label, 80),
          isPrimary: index === 0
        }))
      } : undefined,
      addresses: record.addresses.length ? {
        create: record.addresses.map((item, index) => ({ ...item, isPrimary: index === 0 }))
      } : undefined,
      groupMemberships: record.groupIds.length ? {
        create: [...new Set(record.groupIds)].map((groupId) => ({ groupId }))
      } : undefined,
      customFieldValues: record.customFields.length ? {
        create: record.customFields.map((item) => ({ definitionId: item.definitionId, value: item.value.slice(0, 2000) }))
      } : undefined
    }
  });
  const dates = importedDateRows(resolvedDates, workspaceId, contact.id, timezone);
  if (dates.length) await tx.jumpDate.createMany({ data: dates });
  await tx.auditLog.create({
    data: {
      workspaceId,
      actorType: "USER",
      actorUserId,
      action: "contact.import.create",
      entityType: "Contact",
      entityId: contact.id,
      source: "contacts.import",
      metadata: { format: record.source, sourceRow: record.sourceRow, dateCount: dates.length }
    }
  });
  // A tag's Mix that names a Contact stage starts for them, so it sets that stage (JITM-09 §2.79). The placement below
  // shares the Everyone Mixes; taking them first keeps Mixes before stages in this transaction (LCK-03).
  await shareEveryoneMixes(tx, workspaceId);
  await setStagesFromTagJoins(tx, { workspaceId, joins: [...new Set(record.groupIds)].map((groupId) => ({ contactId: contact.id, groupId })), actorUserId });
  // A file import starts the Mix confirmed in its review, the owner's own choice; phone contacts follow the New contacts
  // setting, which isn't added on top of a Mix their Contact stage will start. Either is an automatic addition: someone
  // who can't start it is skipped, not refused (JITM-09 §2.75, §2.78). The person's one preparation job follows.
  await placeNewContacts(tx, { workspaceId, contactIds: [contact.id], mixId: input.mixId, explicit: typeof input.mixId === "string", queuePreparation: false, actorUserId: input.mixId === undefined ? null : actorUserId, timezone, source: "contacts.import" });
  await queueReconciliation(tx, workspaceId, contact.id);
  return {
    contactId: contact.id,
    message: inactiveTypes.length
      ? `Created. ${inactiveTypes.join(", ")} was kept as an inactive custom date type.`
      : "Contact created."
  };
}

async function mergeImportedContact(tx: Prisma.TransactionClient, input: {
  workspaceId: string;
  actorUserId: string;
  timezone: string;
  region: string;
  record: ImportContactRecord;
  contactId: string;
  preferImported: boolean;
  namePolicy?: NamePolicy;
}): Promise<{ contactId: string; message: string }> {
  const { workspaceId, actorUserId, timezone, region, record, contactId, preferImported } = input;
  const limits = nameLimits(input.namePolicy);
  await assertNoMethodConflict(tx, workspaceId, region, record, contactId);
  const existing = await tx.contact.findFirst({
    where: { id: contactId, workspaceId, archivedAt: null },
    include: {
      emails: true,
      phones: true,
      addresses: true,
      groupMemberships: true,
      customFieldValues: true,
      jumpDates: true
    }
  });
  if (!existing) throw new ImportRowError("The selected existing Contact is no longer available.");

  const resolvedDates = await resolveJumpDates(tx, workspaceId, record.jumpDates);
  const inactiveTypes = [...new Set(
    resolvedDates.map((item) => item.createdInactiveType).filter((value): value is string => Boolean(value))
  )];

  const firstName = preferImported ? clean(record.firstName, CONTACT_NAME_MAX_LENGTH) ?? existing.firstName : existing.firstName ?? clean(record.firstName, CONTACT_NAME_MAX_LENGTH);
  const lastName = preferImported ? clean(record.lastName, CONTACT_NAME_MAX_LENGTH) ?? existing.lastName : existing.lastName ?? clean(record.lastName, CONTACT_NAME_MAX_LENGTH);
  const company = preferImported ? clean(record.company, limits.company) ?? existing.company : existing.company ?? clean(record.company, limits.company);
  const proposedName = clean(record.displayName, limits.displayName) ?? ([firstName, lastName].filter(Boolean).join(" ") || company);
  const displayName = preferImported
    ? proposedName || existing.displayName
    : existing.displayName || proposedName || contactNameForImport(record);
  await tx.contact.update({
    where: { id: existing.id },
    data: {
      firstName,
      lastName,
      company,
      displayName,
      publicNotes: appendImportedNotes(existing.publicNotes, record.publicNotes, record.source)
    }
  });

  const emailByKey = new Map(existing.emails.map((item) => [item.normalized, item]));
  const existingHasPrimaryEmail = existing.emails.some((item) => item.isPrimary);
  if (preferImported && record.emails.length) {
    await tx.contactEmail.updateMany({ where: { contactId }, data: { isPrimary: false } });
  }
  for (let index = 0; index < record.emails.length; index += 1) {
    const item = record.emails[index];
    const normalized = normalizeEmail(item.value);
    const found = emailByKey.get(normalized);
    const shouldBePrimary = preferImported ? index === 0 : !existingHasPrimaryEmail && index === 0;
    if (found) {
      if (preferImported || shouldBePrimary) {
        await tx.contactEmail.update({
          where: { id: found.id },
          data: {
            ...(preferImported ? { email: item.value.trim(), label: clean(item.label, 80) } : {}),
            ...(shouldBePrimary ? { isPrimary: true } : {})
          }
        });
      }
    } else {
      await tx.contactEmail.create({
        data: { contactId, email: item.value.trim(), normalized, label: clean(item.label, 80), isPrimary: shouldBePrimary }
      });
    }
  }

  // The same number already on this person: the row holding the canonical key, else one saved before
  // the phone-key change (matched by its display value), whose key is rewritten to the canonical one.
  const unmatchedPhones = [...existing.phones];
  const existingHasPrimaryPhone = existing.phones.some((item) => item.isPrimary);
  if (preferImported && record.phones.length) {
    await tx.contactPhone.updateMany({ where: { contactId }, data: { isPrimary: false } });
  }
  for (let index = 0; index < record.phones.length; index += 1) {
    const item = record.phones[index];
    const normalized = canonicalPhoneKey(item.value, region);
    const found = unmatchedPhones.find((phone) => phone.normalized === normalized)
      ?? unmatchedPhones.find((phone) => phoneRowKeys(phone, region).includes(normalized) && !existing.phones.some((other) => other.normalized === normalized));
    if (found) unmatchedPhones.splice(unmatchedPhones.indexOf(found), 1);
    const shouldBePrimary = preferImported ? index === 0 : !existingHasPrimaryPhone && index === 0;
    if (found) {
      if (preferImported || shouldBePrimary || found.normalized !== normalized) {
        await tx.contactPhone.update({
          where: { id: found.id },
          data: {
            ...(found.normalized !== normalized ? { normalized } : {}),
            ...(preferImported ? { phone: item.value.trim(), label: clean(item.label, 80) } : {}),
            ...(shouldBePrimary ? { isPrimary: true } : {})
          }
        });
      }
    } else {
      await tx.contactPhone.create({
        data: { contactId, phone: item.value.trim(), normalized, label: clean(item.label, 80), isPrimary: shouldBePrimary }
      });
    }
  }

  const addressKey = (address: {
    street1: string | null;
    street2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
  }) => [address.street1, address.street2, address.city, address.state, address.postalCode, address.country]
    .map(normalizedText)
    .join("|");
  const addressByKey = new Map(existing.addresses.map((item) => [addressKey(item), item]));
  const existingHasPrimaryAddress = existing.addresses.some((item) => item.isPrimary);
  if (preferImported && record.addresses.length) {
    await tx.contactAddress.updateMany({ where: { contactId }, data: { isPrimary: false } });
  }
  for (let index = 0; index < record.addresses.length; index += 1) {
    const item = record.addresses[index];
    const found = addressByKey.get(addressKey(item));
    const shouldBePrimary = preferImported ? index === 0 : !existingHasPrimaryAddress && index === 0;
    if (found) {
      if (shouldBePrimary) await tx.contactAddress.update({ where: { id: found.id }, data: { isPrimary: true } });
    } else {
      await tx.contactAddress.create({ data: { contactId, ...item, isPrimary: shouldBePrimary } });
    }
  }

  const newGroupIds = [...new Set(record.groupIds)].filter(
    (groupId) => !existing.groupMemberships.some((item) => item.groupId === groupId)
  );
  if (newGroupIds.length) {
    await tx.contactGroupMembership.createMany({ data: newGroupIds.map((groupId) => ({ contactId, groupId })) });
    await setStagesFromTagJoins(tx, { workspaceId, joins: newGroupIds.map((groupId) => ({ contactId, groupId })), actorUserId });
  }

  const customByDefinition = new Map(existing.customFieldValues.map((item) => [item.definitionId, item]));
  for (const item of record.customFields) {
    const found = customByDefinition.get(item.definitionId);
    if (!found) {
      await tx.contactCustomFieldValue.create({
        data: { contactId, definitionId: item.definitionId, value: item.value.slice(0, 2000) }
      });
    } else if (preferImported || !found.value.trim()) {
      await tx.contactCustomFieldValue.update({
        where: { id: found.id },
        data: { value: item.value.slice(0, 2000) }
      });
    }
  }

  const existingDateKeys = new Set(existing.jumpDates.map((item) => jumpDateKey(item)));
  const dates = importedDateRows(resolvedDates, workspaceId, contactId, timezone)
    .filter((item) => !existingDateKeys.has(jumpDateKey(item)));
  if (dates.length) await tx.jumpDate.createMany({ data: dates });

  await tx.auditLog.create({
    data: {
      workspaceId,
      actorType: "USER",
      actorUserId,
      action: preferImported ? "contact.import.prefer-imported" : "contact.import.merge",
      entityType: "Contact",
      entityId: contactId,
      source: "contacts.import",
      metadata: { format: record.source, sourceRow: record.sourceRow, dateCount: dates.length }
    }
  });

  await queueReconciliation(tx, workspaceId, contactId);
  return {
    contactId,
    message: inactiveTypes.length
      ? `${preferImported ? "Updated" : "Merged"}. ${inactiveTypes.join(", ")} was kept as an inactive custom date type.`
      : preferImported ? "Contact updated while preserving additional existing values." : "Contact merged."
  };
}

function cachedImportResult(value: Prisma.JsonValue | null): ImportCommitResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.rowId !== "string" || typeof candidate.status !== "string" || typeof candidate.message !== "string") return null;
  const result = candidate as unknown as ImportCommitResult;
  return { rowId: result.rowId, sourceRow: result.sourceRow, status: result.status, contactId: result.contactId, message: result.message };
}

async function saveIdempotentResult(tx: Prisma.TransactionClient, workspaceId: string, key: string, result: ImportCommitResult, importBatchId?: string): Promise<void> {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  // Provenance is server-only. Batch results also contain caller-supplied rejected rows,
  // so Undo must never use their contact IDs as authority to archive a person.
  const response = { ...result, importBatchId: importBatchId ?? null };
  await tx.idempotencyKey.upsert({
    where: { workspaceId_key: { workspaceId, key } },
    create: { workspaceId, key, response, expiresAt },
    update: { response, expiresAt }
  });
}

export async function commitContactImportBatch(input: {
  workspaceId: string;
  actorUserId: string;
  timezone: string;
  importId: string;
  items: ImportCommitItem[];
  /** The Mix new people start: confirmed in a file import's review, or left out to follow the New contacts setting. */
  mixId?: string | null;
  background?: ImportRowLease;
  /** Server-only: Quick Add preserves device normalization; file requests cannot set this. */
  namePolicy?: NamePolicy;
}): Promise<ImportCommitResult[]> {
  if (!/^[a-zA-Z0-9_-]{8,120}$/.test(input.importId)) throw new ImportRowError("The import identifier is invalid.");
  if (input.items.length > 50) throw new ImportRowError("Import no more than 50 rows per request.");
  const results: ImportCommitResult[] = [];
  for (const { record, resolution } of input.items) {
    try {
      const result = await prisma.$transaction(async tx => {
        // This workspace's import key, not the access lock: rows of other workspaces and sign-ins go on.
        await lockWorkspaceImport(tx, input.workspaceId);
        if (input.background) {
          await lockImportJob(tx, input.background.batchId, input.background, input.workspaceId);
          const batch = await lockRunningImport(tx, input.background.batchId, input.workspaceId);
          if (batch.importId !== input.importId || batch.actorUserId !== input.actorUserId) throw new ImportRowError("The import does not belong to this account.");
        } else if (await tx.contactImportBatch.findUnique({ where: { workspaceId_importId: { workspaceId: input.workspaceId, importId: input.importId } }, select: { id: true } })) {
          throw new ContactImportInputError("This import already has a saved batch. Open its results to review its status.");
        }
        const owner = await tx.workspace.findFirst({ where: { id: input.workspaceId, ownerId: input.actorUserId, owner: { suspendedAt: null } }, select: { id: true } });
        if (!owner && input.background) throw new Error("The import account is unavailable. Restore access before retrying.");
        if (!owner) throw new ImportRowError("This account cannot import contacts right now.");
        const key = `contact-import:${input.importId}:${record.rowId}`;
        const cached = await tx.idempotencyKey.findUnique({ where: { workspaceId_key: { workspaceId: input.workspaceId, key } }, select: { response: true } });
        const previous = cachedImportResult(cached?.response ?? null);
        if (previous) return previous;
        const region = await workspacePhoneRegion(tx, input.workspaceId);
        const row = collapseImportPhones(record, region);
        validateImportRecord(row, input.namePolicy);
        await validateWorkspaceReferences(tx, input.workspaceId, row);
        if (resolution.rowId !== row.rowId) throw new ImportRowError("The duplicate resolution does not match this import row.");
        let status: ImportCommitResult["status"] = "SKIPPED";
        let outcome: { contactId: string; message: string };
        if (resolution.action === "SKIP") {
          outcome = { contactId: resolution.targetContactId ?? "", message: "Skipped by user." };
        } else if (resolution.action === "CREATE") {
          outcome = await createImportedContact(tx, { ...input, region, record: row }); status = "CREATED";
        } else {
          if (!resolution.targetContactId) throw new ImportRowError("Choose the existing Contact to update.");
          outcome = await mergeImportedContact(tx, { ...input, region, record: row, contactId: resolution.targetContactId, preferImported: resolution.action === "REPLACE" });
          status = resolution.action === "REPLACE" ? "REPLACED" : "MERGED";
        }
        const saved: ImportCommitResult = { rowId: record.rowId, sourceRow: record.sourceRow, status, contactId: outcome.contactId || null, message: outcome.message };
        // Contact, dates, audit, preparation job and retry receipt commit together.
        await saveIdempotentResult(tx, input.workspaceId, key, saved, input.background?.batchId);
        return saved;
      }, { timeout: 15_000, maxWait: 10_000 });
      results.push(result);
    } catch (error) {
      // Database/lease failures must retry the batch; they are not rejected rows.
      if (!(error instanceof ImportRowError)) throw error;
      results.push({ rowId: record.rowId, sourceRow: record.sourceRow, status: "FAILED", contactId: null, message: error.message });
    }
  }
  return results;
}

const IMPORT_UNDO_MS = 10_000;

function archivedCount(value: Prisma.JsonValue | null | undefined): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return typeof value.archivedCount === "number" ? value.archivedCount : null;
}

/** Reopening results never restarts the ten seconds measured from server completion. `remainingMs` is that time by the server's clock. */
export async function contactImportUndoState(workspaceId: string, actorUserId: string, batchId: string) {
  const batch = await prisma.contactImportBatch.findFirst({
    where: { id: batchId, workspaceId, actorUserId, workspace: { ownerId: actorUserId, owner: { suspendedAt: null } } },
    select: { completedAt: true, status: true, createdCount: true }
  });
  if (!batch?.completedAt || !["COMPLETED", "PARTIAL"].includes(batch.status) || !batch.createdCount) return null;
  const receipt = await prisma.idempotencyKey.findUnique({
    where: { workspaceId_key: { workspaceId, key: `contact-import-undo:${batchId}` } }, select: { response: true }
  });
  const expiresAt = batch.completedAt.getTime() + IMPORT_UNDO_MS;
  return { expiresAt: new Date(expiresAt).toISOString(), remainingMs: Math.max(0, expiresAt - Date.now()), archivedCount: archivedCount(receipt?.response) };
}

export async function undoContactImport(input: { workspaceId: string; actorUserId: string; batchId: string }): Promise<{ archivedCount: number }> {
  const { workspaceId, actorUserId, batchId } = input;
  return prisma.$transaction(async tx => {
    // Serializes concurrent Undo requests and import row writes, in the import lock order.
    await lockWorkspaceImport(tx, workspaceId);
    const batch = await tx.contactImportBatch.findFirst({
      where: { id: batchId, workspaceId, actorUserId, workspace: { ownerId: actorUserId, owner: { suspendedAt: null } } },
      select: { status: true, completedAt: true, importId: true }
    });
    if (!batch) throw new ContactImportInputError("This import is not available in your account.");
    const key = `contact-import-undo:${batchId}`;
    const previous = await tx.idempotencyKey.findUnique({ where: { workspaceId_key: { workspaceId, key } }, select: { response: true } });
    const count = archivedCount(previous?.response);
    // A lost response can be retried after expiry without performing another archive,
    // including when someone has since restored one of the people.
    if (count !== null) return { archivedCount: count };
    if (!batch.completedAt || !["COMPLETED", "PARTIAL"].includes(batch.status)) {
      throw new ContactImportInputError("Undo is available after the import finishes.");
    }
    const now = new Date();
    if (now.getTime() >= batch.completedAt.getTime() + IMPORT_UNDO_MS) {
      throw new ContactImportInputError("The 10 seconds to undo this import have passed.");
    }
    const receipts = await tx.idempotencyKey.findMany({
      where: {
        workspaceId, key: { startsWith: `contact-import:${batch.importId}:` },
        AND: [{ response: { path: ["importBatchId"], equals: batchId } }, { response: { path: ["status"], equals: "CREATED" } }]
      },
      select: { response: true }
    });
    const ids = [...new Set(receipts.flatMap(receipt => {
      const result = cachedImportResult(receipt.response);
      return result?.contactId ? [result.contactId] : [];
    }))];
    // Match archiveContactAction: retain history, cancel pending work and reconcile.
    // Return only actual writes, even if another archive wins the race for a person.
    const contacts = await tx.contact.updateManyAndReturn({
      where: { workspaceId, id: { in: ids }, archivedAt: null }, data: { archivedAt: now }, select: { id: true, displayName: true }
    });
    const contactIds = contacts.map(contact => contact.id);
    await tx.jump.updateMany({
      where: { workspaceId, contactId: { in: contactIds }, status: "PENDING" },
      data: { status: "CANCELED", completedAt: null, completionMethod: "contact_archived" }
    });
    if (contacts.length) {
      await tx.job.createMany({ data: contacts.map(contact => ({ workspaceId, task: "generate-jumps", payload: { contactId: contact.id } })) });
      await tx.auditLog.createMany({ data: contacts.map(contact => ({
        workspaceId, actorType: "USER" as const, actorUserId, action: "contact.archive", entityType: "Contact", entityId: contact.id,
        source: "contacts.import.undo", metadata: { batchId, displayName: contact.displayName, archivedAt: now.toISOString() }
      })) });
    }
    const result = { archivedCount: contacts.length };
    await tx.idempotencyKey.create({ data: { workspaceId, key, response: result, expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) } });
    return result;
  }, { timeout: 15_000, maxWait: 10_000 });
}
