"use client";

import { contactLabel } from "@/lib/contact-identity";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { Notice } from "@/components/Notice";
import { ProgressBar } from "@/components/ProgressBar";
import { useConfirmDialog } from "@/components/useConfirmDialog";
import { importStatusLabel, recurrenceLabel } from "@/lib/display-labels";
import {
  buildImportRows,
  contactNameForImport,
  countRowsWithoutContactMethod,
  createImportErrorCsv,
  createSampleImportCsv,
  decodeMappingTarget,
  encodeMappingTarget,
  guessImportMappings,
  importDateQuestions,
  type ImportDateOrder,
  parseContactFile,
  validateContactFileName,
  type ImportColumnMapping,
  type ImportCommitResult,
  type ImportCustomFieldOption,
  type ImportDateTypeOption,
  type ImportMappingTarget,
  type ImportMatch,
  type ImportResolution,
  type ImportResolutionAction,
  type ParsedImportTable,
  type PreparedImportRow
} from "@/lib/contact-import";

export type ContactImportGroup = {
  id: string;
  name: string;
  contactCount: number;
};

type ImportUsage = {
  activeContacts: number;
  contactLimit: number;
  remainingContacts: number;
};

type ImportBatch = {
  id: string;
  importId: string;
  sourceFileName: string | null;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "CANCELED";
  totalRows: number;
  processedRows: number;
  progress: number;
  createdCount: number;
  mergedCount: number;
  replacedCount: number;
  skippedCount: number;
  failedCount: number;
  results: ImportCommitResult[];
  errorSummary: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  /** `until` is when Undo ends on this page's own running clock (`withUndoEnd`). */
  undo?: { expiresAt: string; remainingMs: number; until?: number; archivedCount: number | null } | null;
};

/**
 * The server says how long is left. That is counted from when the page asked, on a clock that never jumps, so a slow
 * answer or a changed device clock can't offer Undo after the server has closed it.
 */
const withUndoEnd = (batch: ImportBatch, asked: number): ImportBatch => batch.undo ? { ...batch, undo: { ...batch.undo, until: asked + batch.undo.remainingMs } } : batch;

type Stage = "DATES" | "CHOOSE" | "REVIEW" | "RESULTS";

/** Where keyboard focus goes after a step the person asked for; `count` makes a repeated request run again. */
type FocusRequest = { target: "heading" | "error"; count: number };

const FIELD_OPTIONS: { value: string; label: string }[] = [
  { value: "ignore", label: "Do not import" },
  { value: "field:firstName", label: "Contact · First name" },
  { value: "field:lastName", label: "Contact · Last name" },
  { value: "field:displayName", label: "Contact · Full/display name" },
  { value: "field:company", label: "Contact · Company" },
  { value: "field:email", label: "Contact · Email" },
  { value: "field:phone", label: "Contact · Phone" },
  { value: "field:address", label: "Contact · Full address" },
  { value: "field:street1", label: "Contact · Address line 1" },
  { value: "field:street2", label: "Contact · Address line 2" },
  { value: "field:city", label: "Contact · City" },
  { value: "field:state", label: "Contact · State / region" },
  { value: "field:postalCode", label: "Contact · ZIP / postal code" },
  { value: "field:country", label: "Contact · Country" },
  { value: "field:publicNotes", label: "Contact · Notes" }
];

function chunk<T>(items: T[], size: number): T[][] {
  const output: T[][] = [];
  for (let index = 0; index < items.length; index += size) output.push(items.slice(index, index + size));
  return output;
}

function downloadText(fileName: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function importRequest<T>(payload: unknown): Promise<T> {
  const response = await fetch("/api/contacts/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(body?.error || "The import request failed.");
  return body as T;
}

function makeImportId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `import-${crypto.randomUUID()}`;
  return `import-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function mappingOptionsForHeader(header: string, dateTypes: ImportDateTypeOption[], customFields: ImportCustomFieldOption[]) {
  const options = [...FIELD_OPTIONS];
  for (const field of customFields) options.push({ value: `custom:${field.id}`, label: `Custom field · ${field.name}` });
  for (const type of dateTypes) {
    for (const recurrence of ["NONE", "MONTHLY", "YEARLY"] as const) {
      options.push({
        value: encodeMappingTarget({ kind: "DATE", dateTypeId: type.id, dateTypeName: null, recurrence }),
        label: `Saved date · ${type.name} · ${recurrenceLabel(recurrence)}`
      });
    }
  }
  const inferredName = header.replace(/[_-]+/g, " ").replace(/\b(date|dt)\b/gi, "").replace(/\s+/g, " ").trim() || "Imported Date";
  for (const recurrence of ["NONE", "MONTHLY", "YEARLY"] as const) {
    const target: ImportMappingTarget = { kind: "DATE", dateTypeId: null, dateTypeName: inferredName, recurrence };
    options.push({ value: encodeMappingTarget(target), label: `New saved date type · ${inferredName} · ${recurrenceLabel(recurrence)}` });
  }
  return options;
}

function defaultResolution(match: ImportMatch): ImportResolution {
  return { rowId: match.rowId, action: match.recommendedAction, targetContactId: match.candidates[0]?.contactId ?? null };
}

function actionLabel(action: ImportResolutionAction): string {
  if (action === "CREATE") return "Create new Contact";
  if (action === "MERGE") return "Merge without overwriting";
  if (action === "REPLACE") return "Update from the file";
  return "Skip row";
}

function terminal(status: ImportBatch["status"]): boolean {
  return ["COMPLETED", "PARTIAL", "FAILED", "CANCELED"].includes(status);
}

function batchDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(date);
}

/** Up to three Mix names, then how many more, so a long list never hides that it was cut. */
function everyoneMixNames(names: string[]): string {
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ");
}

export function ContactImportWizardV2({
  groups,
  customFields,
  dateTypes,
  initialUsage,
  mixes = [],
  defaultMixId = null,
  stageNote = null,
  stageMixId = null,
  everyoneMixes = []
}: {
  groups: ContactImportGroup[];
  customFields: ImportCustomFieldOption[];
  dateTypes: ImportDateTypeOption[];
  initialUsage: ImportUsage;
  /** Mixes the new people can start; the review asks, with the New contacts setting's Mix preselected (JITM-09 §2.78). */
  mixes?: Array<{ id: string; name: string }>;
  defaultMixId?: string | null;
  /** The Mix the new people's Contact stage starts, said beside the choice. */
  stageNote?: string | null;
  stageMixId?: string | null;
  /** Names of Mixes for Everyone, which new people join too. */
  everyoneMixes?: string[];
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("CHOOSE");
  const [table, setTable] = useState<ParsedImportTable | null>(null);
  const [questions, setQuestions] = useState<ReturnType<typeof importDateQuestions>>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [orders, setOrders] = useState<Map<string, ImportDateOrder>>(new Map());
  const question = questions[questionIndex];
  const [mapping, setMapping] = useState<ImportColumnMapping>({});
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [preparedRows, setPreparedRows] = useState<PreparedImportRow[]>([]);
  const [matches, setMatches] = useState<ImportMatch[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, ImportResolution>>({});
  const [mixChoice, setMixChoice] = useState(defaultMixId ?? "");
  const [usage, setUsage] = useState(initialUsage);
  const [importId, setImportId] = useState(makeImportId);
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [undoAvailable, setUndoAvailable] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const undoNoticeRef = useRef<HTMLDivElement>(null);
  const [recentBatches, setRecentBatches] = useState<ImportBatch[]>([]);
  const [busy, setBusy] = useState(false);
  const [pollError, setPollError] = useState<string | null>(null);
  const [pollVersion, setPollVersion] = useState(0);
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const mappingRef = useRef<HTMLDetailsElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const requestFocus = (target: FocusRequest["target"]) => setFocusRequest((current) => ({ target, count: (current?.count ?? 0) + 1 }));
  const [confirm, confirmDialog] = useConfirmDialog();

  const validRows = useMemo(() => preparedRows.filter((row) => row.errors.length === 0), [preparedRows]);
  const invalidRows = useMemo(() => preparedRows.filter((row) => row.errors.length > 0), [preparedRows]);
  const matchByRow = useMemo(() => new Map(matches.map((match) => [match.rowId, match])), [matches]);
  const issueRows = useMemo(() => preparedRows.filter((row) => row.errors.length > 0 || (matchByRow.get(row.record.rowId)?.kind ?? "NONE") !== "NONE"), [preparedRows, matchByRow]);
  const cleanRows = validRows.length - issueRows.filter((row) => row.errors.length === 0).length;
  const planned = useMemo(() => {
    const values = Object.values(resolutions);
    return {
      create: values.filter((item) => item.action === "CREATE").length,
      merge: values.filter((item) => item.action === "MERGE").length,
      replace: values.filter((item) => item.action === "REPLACE").length,
      skip: values.filter((item) => item.action === "SKIP").length + invalidRows.length
    };
  }, [resolutions, invalidRows.length]);
  // Rows with no phone or email import as names only; Today cannot prepare anything for them.
  // Usually the file's phone or email columns were not recognised, so the fix is the mapping.
  const rowsWithoutContactMethod = useMemo(() => countRowsWithoutContactMethod(preparedRows), [preparedRows]);
  const mostRowsLackContactMethod = rowsWithoutContactMethod * 2 > preparedRows.length;
  const contactMethodSummary = `${rowsWithoutContactMethod.toLocaleString()} of ${preparedRows.length.toLocaleString()} ${preparedRows.length === 1 ? "row" : "rows"} ${rowsWithoutContactMethod === 1 ? "has" : "have"} no phone or email`;
  const openMappingEditor = () => {
    setMappingOpen(true);
    requestAnimationFrame(() => {
      mappingRef.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      mappingRef.current?.querySelector("select")?.focus({ preventScroll: true });
    });
  };

  const loadRecent = async () => {
    try {
      const asked = performance.now();
      const response = await fetch("/api/contacts/import", { cache: "no-store" });
      const payload = await response.json() as { batches?: ImportBatch[] };
      if (!response.ok) throw new Error("Recent imports are unavailable. Reload to try again.");
      const batches = (payload.batches ?? []).map(item => withUndoEnd(item, asked));
      setRecentBatches(batches);
      const active = batches.find((item) => !terminal(item.status));
      if (active && !batch) { setBatch(active); setStage("RESULTS"); }
    } catch { setError("Recent imports could not be checked. Your saved imports are unchanged; reload to retry."); }
  };

  useEffect(() => { void loadRecent(); }, []);

  useEffect(() => {
    setUndoError(null);
  }, [batch?.id]);

  useEffect(() => {
    const remaining = batch?.undo && batch.undo.archivedCount === null ? (batch.undo.until ?? 0) - performance.now() : 0;
    setUndoAvailable(remaining > 0);
    if (remaining <= 0) return;
    const timer = setTimeout(() => {
      // Do not strand keyboard focus when the timed action leaves.
      if (undoNoticeRef.current?.contains(document.activeElement)) undoNoticeRef.current.focus();
      setUndoAvailable(false);
    }, remaining);
    return () => clearTimeout(timer);
  }, [batch?.id, batch?.undo?.expiresAt, batch?.undo?.archivedCount]);

  useEffect(() => {
    if (undoAvailable) undoNoticeRef.current?.focus();
  }, [undoAvailable, batch?.id]);

  const undoImport = async () => {
    if (!batch || undoBusy) return;
    const batchId = batch.id;
    setUndoBusy(true);
    setUndoError(null);
    try {
      const result = await importRequest<{ archivedCount: number }>({ mode: "undo", batchId });
      setBatch(current => current?.id === batchId && current.undo
        ? { ...current, undo: { ...current.undo, archivedCount: result.archivedCount } } : current);
      undoNoticeRef.current?.focus();
      void loadRecent();
    } catch (cause) {
      setUndoError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Undo could not be confirmed. Check your connection and try again.");
      undoNoticeRef.current?.focus();
    } finally { setUndoBusy(false); }
  };

  // A step the person started replaces what they were using, so focus follows it: the new step's heading, or the
  // error notice when the step failed (JITM-10 §2). Nothing runs on first render, so the page's own focus stays.
  useEffect(() => {
    if (!focusRequest) return;
    const target = focusRequest.target === "error" ? errorRef.current?.querySelector<HTMLElement>('[role="alert"]') : headingRef.current;
    if (!target) return;
    target.tabIndex = -1;
    target.focus();
  }, [focusRequest]);

  useEffect(() => {
    if (!batch || terminal(batch.status)) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    setPollError(null);
    const check = async () => {
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const asked = performance.now();
        const response = await fetch(`/api/contacts/import?batchId=${encodeURIComponent(batch.id)}`, { cache: "no-store", signal: controller.signal });
        const payload = await response.json() as { batch?: ImportBatch };
        if (!response.ok || !payload.batch) throw new Error("Status unavailable");
        if (!alive) return;
        setLastChecked(new Date().toISOString()); setBatch(withUndoEnd(payload.batch, asked)); setPollError(null);
        if (terminal(payload.batch.status)) void loadRecent();
        else timer = setTimeout(check, 1500);
      } catch {
        if (alive) setPollError("Import status could not be checked. These are the last known results; the import may still be running. Check your connection and retry.");
      } finally { clearTimeout(timeout); }
    };
    void check();
    return () => { alive = false; controller.abort(); clearTimeout(timer); };
  }, [batch?.id, batch?.status, pollVersion]);

  const analyze = async (sourceTable: ParsedImportTable, sourceMapping: ImportColumnMapping, sourceGroups: string[], dateOrders = new Map<string, ImportDateOrder>()) => {
    setBusy(true);
    setError(null);
    try {
      const checks = importDateQuestions(sourceTable, sourceMapping);
      if (checks.some(check => !dateOrders.has(check.header))) {
        setQuestions(checks);
        setOrders(dateOrders);
        setQuestionIndex(0);
        setStage("DATES");
        requestFocus("heading");
        return;
      }
      setQuestions(checks);
      const rows = buildImportRows(sourceTable, sourceMapping, sourceGroups, dateOrders);
      if (!rows.length) throw new Error("No Contact rows were found after mapping.");
      const analyzable = rows.filter((row) => row.errors.length === 0).map((row) => row.record);
      const collected: ImportMatch[] = [];
      let currentUsage = usage;
      for (const group of chunk(analyzable, 100)) {
        const response = await importRequest<{ matches: ImportMatch[]; usage: ImportUsage }>({ mode: "match", records: group });
        collected.push(...response.matches);
        currentUsage = response.usage;
      }
      setPreparedRows(rows);
      setMatches(collected);
      setResolutions(Object.fromEntries(collected.map((match) => [match.rowId, defaultResolution(match)])));
      setUsage(currentUsage);
      setStage("REVIEW");
      requestFocus("heading");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The file could not be analyzed.");
      requestFocus("error");
    } finally {
      setBusy(false);
    }
  };

  const selectFile = async (file: File | null) => {
    if (!file) return;
    // Allow choosing the same file again after correcting a rejected export.
    if (fileInputRef.current) fileInputRef.current.value = "";
    setBusy(true);
    setError(null);
    try {
      validateContactFileName(file.name);
      const parsed = parseContactFile(await file.text(), file.name);
      const guessed = guessImportMappings(parsed.headers, dateTypes, customFields);
      setTable(parsed);
      setMapping(guessed);
      setImportId(makeImportId());
      await analyze(parsed, guessed, selectedGroups);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The selected file could not be read.");
      requestFocus("error");
      setBusy(false);
    }
  };

  const updateResolution = (rowId: string, patch: Partial<ImportResolution>) => {
    setResolutions((current) => ({
      ...current,
      [rowId]: { ...(current[rowId] ?? { rowId, action: "SKIP", targetContactId: null }), ...patch, rowId }
    }));
  };

  const queueImport = async (onlyFailed = false) => {
    if (!table) return;
    if (!onlyFailed && mostRowsLackContactMethod) {
      const proceed = await confirm({
        title: "Most rows have no phone or email",
        description: `${contactMethodSummary}. Those people will be saved with names only, and Today cannot prepare a call or message for them. If the file has phone or email columns, go back and check the field mapping first.`,
        confirmLabel: "Import anyway",
        cancelLabel: "Go back"
      });
      if (!proceed) return;
    }
    setBusy(true);
    setError(null);
    try {
      const failedIds = onlyFailed && batch
        ? new Set(batch.results.filter((item) => item.status === "FAILED").map((item) => item.rowId))
        : null;
      const selectedRows = validRows.filter((row) => !failedIds || failedIds.has(row.record.rowId));
      const items = selectedRows.map((row) => ({
        record: row.record,
        resolution: resolutions[row.record.rowId] ?? { rowId: row.record.rowId, action: "SKIP" as const, targetContactId: null }
      }));
      const initialResults: ImportCommitResult[] = failedIds ? [] : invalidRows.map((row) => ({
        rowId: row.record.rowId,
        sourceRow: row.record.sourceRow,
        status: "FAILED",
        contactId: null,
        message: row.errors.join("; ")
      }));
      const nextImportId = onlyFailed ? makeImportId() : importId, asked = performance.now();
      const response = await importRequest<{ batch: ImportBatch }>({
        mode: "queue",
        importId: nextImportId,
        sourceFileName: table.fileName,
        items,
        initialResults,
        mixId: mixChoice || null
      });
      setImportId(nextImportId);
      setBatch(withUndoEnd(response.batch, asked));
      setStage("RESULTS");
      requestFocus("heading");
      void loadRecent();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import could not start.");
      requestFocus("error");
    } finally {
      setBusy(false);
    }
  };

  const cancelBatch = async () => {
    if (!batch || busy) return;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/contacts/import?batchId=${encodeURIComponent(batch.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Cancellation could not be confirmed. Retry or check the import status; it may still be running.");
      setBatch({ ...batch, status: "CANCELED", errorSummary: "Canceled by user.", completedAt: new Date().toISOString() });
      setPollError(null); void loadRecent();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Cancellation could not be confirmed. Check your connection and retry."); requestFocus("error"); }
    finally { setBusy(false); }
  };

  const reset = () => {
    setStage("CHOOSE");
    setTable(null);
    setMapping({});
    setQuestions([]);
    setOrders(new Map());
    setMappingOpen(false);
    setPreparedRows([]);
    setMatches([]);
    setResolutions({});
    setMixChoice(defaultMixId ?? "");
    setUsage(initialUsage);
    setImportId(makeImportId());
    setBatch(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    requestFocus("heading");
  };

  const downloadErrors = () => {
    if (!batch?.failedCount) return;
    downloadText(`jump-in-the-mix-import-errors-${new Date().toISOString().slice(0, 10)}.csv`, createImportErrorCsv(batch.results));
  };

  return (
    <div className="import-wizard">
      {/* Opening the page is the start of the import, so the first part is half filled before a file is chosen. */}
      <ProgressBar label="Contact import progress" steps={["Choose file", "Review", "Import"]}
        done={stage === "CHOOSE" ? 0.5 : stage === "DATES" ? 1 + 0.5 * (questionIndex + 1) / questions.length : stage === "REVIEW" ? 1.5 : batch && terminal(batch.status) ? 3 : 2 + (batch?.progress ?? 0) / 100} />

      {error && <div ref={errorRef}><Notice type="error">{error}</Notice></div>}

      {stage === "CHOOSE" && (
        <section className="card import-stage">
          <div className="import-stage-heading">
            <div><h2 ref={headingRef}>Choose a Contact file</h2><p>A CSV or vCard file, up to 5,000 people and 10 MB.</p></div>
          </div>
          <label className="import-drop-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void selectFile(event.dataTransfer.files?.[0] ?? null); }}>
            <input ref={fileInputRef} type="file" accept=".csv,.vcf,.vcard,text/csv,text/vcard" onChange={(event) => void selectFile(event.target.files?.[0] ?? null)} disabled={busy} />
            <span className="import-drop-hint"><AppIcon name="import" />Drop a file here, or</span>
            <span className="button primary" aria-disabled={busy || undefined}>{busy ? "Reading the file…" : "Choose a file"}</span>
          </label>
          <button className="text-button import-sample" type="button" onClick={() => downloadText("jump-in-the-mix-contact-import-sample.csv", createSampleImportCsv())}>Download a sample file</button>
          <div className="import-privacy-note"><strong>Only your account can access the contacts you import.</strong><span>We check for matching email addresses and phone numbers. You decide what to do with possible duplicates.</span></div>
          <p className="import-phone-link"><Link className="inline-action" href="/contacts/from-phone">Adding people from your phone?</Link></p>
        </section>
      )}

      {stage === "DATES" && table && question && (
        <section className="card form-stack import-date-check">
          <h2 ref={headingRef}>Check dates in “{question.header}”</h2>
          <p>“{question.sample}” could mean either date. Which order does this column use?</p>
          <fieldset className="form-stack">
            <legend>Date order · {questionIndex + 1} of {questions.length}</legend>
            {(["MDY", "DMY"] as const).map(order => (
              <label className="checkbox-card" key={order}>
                <input type="radio" name="dateOrder" disabled={busy} checked={orders.get(question.header) === order}
                  onChange={() => setOrders(current => new Map(current).set(question.header, order))} />
                {question[order]} · {order === "MDY" ? "Month first" : "Day first"}
              </label>
            ))}
          </fieldset>
          <div className="import-stage-actions">
            <button type="button" className="button" disabled={busy} onClick={() => {
              if (!questionIndex) reset();
              else { setQuestionIndex(questionIndex - 1); requestFocus("heading"); }
            }}>{questionIndex ? "Previous column" : "Choose another file"}</button>
            <button type="button" className="button primary" disabled={busy || !orders.has(question.header)} onClick={() => {
              if (questionIndex + 1 === questions.length) void analyze(table, mapping, selectedGroups, orders);
              else { setQuestionIndex(questionIndex + 1); requestFocus("heading"); }
            }}>{busy ? "Checking contacts…" : questionIndex + 1 === questions.length ? "Review contacts" : "Check next column"}</button>
          </div>
        </section>
      )}

      {stage === "REVIEW" && table && (
        <section className={`card import-stage${questions.length || preparedRows.some(row => row.warnings.some(w => w.includes("unreadable date"))) ? " import-date-review" : ""}`}>
          <div className="import-stage-heading">
            <div><h2 ref={headingRef}>Review import</h2><p>{table.fileName} · {table.rows.length.toLocaleString()} rows · {cleanRows.toLocaleString()} ready to import.</p></div>
            <button className="text-button" type="button" onClick={reset}>Choose another file</button>
          </div>

          {questions.map(check => <p key={check.header}>{check.header} · {check.sample} → {check[orders.get(check.header)!]} <button type="button" className="text-button" onClick={() => { setQuestionIndex(questions.indexOf(check)); setStage("DATES"); requestFocus("heading"); }} disabled={busy}>Change date order</button></p>)}
          {rowsWithoutContactMethod > 0 && (
            <Notice type="info">
              <strong>{contactMethodSummary}.</strong> Those people will be saved with names only, so Today cannot prepare a call or message for them. If the file has phone or email columns, check that they are mapped. <button className="button small" type="button" onClick={openMappingEditor}>Check field mapping</button>
            </Notice>
          )}

          <details ref={mappingRef} open={mappingOpen} onToggle={(event) => setMappingOpen(event.currentTarget.open)}>
            <summary>Review or adjust field mapping</summary>
            <div className="import-mapping-list">
              {table.headers.map((header) => {
                const samples = table.rows.map((row) => row[header]).filter(Boolean).slice(0, 3);
                return <label className="import-mapping-row" key={header}><span><strong>{header}</strong><small>{samples.join(" · ") || "No sample value"}</small></span><select value={mapping[header] ?? "ignore"} onChange={(event) => setMapping((current) => ({ ...current, [header]: event.target.value }))}>{mappingOptionsForHeader(header, dateTypes, customFields).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
              })}
            </div>
            {groups.length > 0 && <fieldset className="import-groups"><legend>Add optional tags to imported contacts</legend><div className="group-choice-grid">{groups.map((group) => <label className="checkbox-card" key={group.id}><input type="checkbox" checked={selectedGroups.includes(group.id)} onChange={() => setSelectedGroups((current) => current.includes(group.id) ? current.filter((id) => id !== group.id) : [...current, group.id])} /><span><strong>{group.name}</strong><small>{group.contactCount} current contacts</small></span></label>)}</div></fieldset>}
            <button className="button" type="button" disabled={busy} onClick={() => void analyze(table, mapping, selectedGroups)}>{busy ? "Reanalyzing…" : "Apply mapping changes"}</button>
          </details>

          <div className="import-summary-grid">
            <div><strong>{planned.create}</strong><span>Create</span></div>
            <div><strong>{planned.merge}</strong><span>Merge</span></div>
            <div><strong>{planned.replace}</strong><span>Update from file</span></div>
            <div><strong>{planned.skip}</strong><span>Skip / invalid</span></div>
          </div>

          {(() => {
            const dropped = validRows.flatMap((row) => row.warnings.filter((warning) => warning.includes("unreadable date")).map((warning) => `Row ${row.record.sourceRow}: ${warning}`));
            return dropped.length ? <Notice type="info">{dropped.length === 1 ? "1 date could not be read and will be left out; the person still imports." : `${dropped.length} dates could not be read and will be left out; the people still import.`}<ul>{dropped.slice(0, 10).map((item) => <li key={item}>{item}</li>)}</ul>{dropped.length > 10 && <p>And {dropped.length - 10} more.</p>}</Notice> : null;
          })()}
          {issueRows.length ? <div className="import-dedupe-list">{issueRows.map((row) => {
            if (row.errors.length) return <article className="import-dedupe-card invalid" key={row.record.rowId}><div><span className="status-pill">Row {row.record.sourceRow}</span><h3>{contactNameForImport(row.record)}</h3><p>{row.errors.join(" · ")}</p></div><strong>Will be reported as failed</strong></article>;
            const match = matchByRow.get(row.record.rowId);
            if (!match) return null;
            const resolution = resolutions[row.record.rowId] ?? defaultResolution(match);
            const actions: ImportResolutionAction[] = match.kind === "NONE" ? ["CREATE", "SKIP"] : match.kind === "FUZZY" ? ["MERGE", "REPLACE", "CREATE", "SKIP"] : ["MERGE", "REPLACE", "SKIP"];
            return <article className="import-dedupe-card" key={row.record.rowId}><div className="import-dedupe-source"><span className="status-pill">Row {row.record.sourceRow}</span><h3>{contactNameForImport(row.record)}</h3><p>{row.record.company || row.record.emails[0]?.value || row.record.phones[0]?.value || "No Contact method"}</p></div><div className="import-match-detail"><strong>{match.kind === "EXACT" ? "Exact duplicate" : match.kind === "AMBIGUOUS" ? "Multiple exact matches" : "Possible duplicate"}</strong>{match.candidates.length > 0 && <><select aria-label={`Existing Contact for row ${row.record.sourceRow}`} value={resolution.targetContactId ?? match.candidates[0]?.contactId ?? ""} onChange={(event) => updateResolution(row.record.rowId, { targetContactId: event.target.value })}>{match.candidates.map((candidate) => <option key={candidate.contactId} value={candidate.contactId}>{contactLabel(candidate)}</option>)}</select><small>{match.candidates.find((candidate) => candidate.contactId === (resolution.targetContactId ?? match.candidates[0]?.contactId))?.matchReasons.join(" · ")}</small></>}</div><label className="field"><span>Decision</span><select value={resolution.action} onChange={(event) => updateResolution(row.record.rowId, { action: event.target.value as ImportResolutionAction })}>{actions.map((action) => <option key={action} value={action}>{actionLabel(action)}</option>)}</select></label></article>;
          })}</div> : <div className="empty-state compact"><h3>No issues need review</h3><p>Every row is ready to create.</p></div>}

          <details><summary>Preview mapped contacts ({Math.min(5, validRows.length)} of {validRows.length})</summary>{validRows.slice(0, 5).map(row => <article className="card" key={row.record.rowId}><strong>{contactNameForImport(row.record)}</strong><p>{row.record.company || "No company"}</p><p>Email: {row.record.emails.map(item => item.value).join(", ") || "None"}</p><p>Phone: {row.record.phones.map(item => item.value).join(", ") || "None"}</p>{row.record.jumpDates.map(date => <p key={date.label}>{date.label} · {date.label && row.raw[date.label]} → {date.dateValue ?? `${date.month}/${date.day}`}</p>)}</article>)}</details>
          {planned.create > 0 && (mixes.length > 0 || everyoneMixes.length > 0) && <fieldset className="import-mix-choice">
            <legend>New people and Mixes</legend>
            {mixes.length > 0 && <div className="field"><label htmlFor="importMixChoice">Add the {planned.create.toLocaleString()} new {planned.create === 1 ? "person" : "people"} to a Mix</label><select id="importMixChoice" value={mixChoice} onChange={(event) => setMixChoice(event.target.value)} aria-describedby="importMixChoiceHint"><option value="">Don’t add them to a Mix</option>{mixes.map((mix) => <option key={mix.id} value={mix.id}>{mix.name}</option>)}</select><small id="importMixChoiceHint">{[stageNote, mixChoice ? (stageNote ? (mixChoice === stageMixId ? "" : "The Mix you choose here starts too, on the day they’re imported.") : "It starts for each of them on the day they’re imported.") : stageNote ? "" : "They’ll show as No Mix until you choose one."].filter(Boolean).join(" ")}</small></div>}
            {everyoneMixes.length > 0 && <p className="muted-copy">{everyoneMixNames(everyoneMixes)} {everyoneMixes.length === 1 ? "is for everyone, so it starts" : "are for everyone, so they start"} for the new people too.</p>}
          </fieldset>}
          <div className="import-stage-actions"><button className="text-button" type="button" onClick={reset}>Back</button><button className="button primary" type="button" disabled={busy || !validRows.length} onClick={() => void queueImport()}>{busy ? "Starting the import…" : `Import ${validRows.length} ${validRows.length === 1 ? "person" : "people"}`}</button></div>
        </section>
      )}

      {stage === "RESULTS" && batch && (
        <section className="card import-stage import-results-stage" aria-live="polite">
          <div className="import-stage-heading"><div><h2 ref={headingRef}>{terminal(batch.status) ? "Import results" : pollError ? "Import status unavailable" : batch.status === "QUEUED" ? "Import is waiting to start" : "Import is running"}</h2><p>{batch.sourceFileName || "Contact import"} · created {batchDate(batch.createdAt)}.{!terminal(batch.status) && " You may close this page; the import will continue."}</p></div><span className={`status-pill ${batch.status === "COMPLETED" ? "done" : ""}`}>{importStatusLabel(batch.status, batch.createdCount + batch.mergedCount + batch.replacedCount)}</span></div>
          {batch.undo && <div ref={undoNoticeRef} tabIndex={-1}>
            <Notice type={undoError ? "error" : "success"}>
              {batch.undo.archivedCount !== null
                ? `${batch.undo.archivedCount} new ${batch.undo.archivedCount === 1 ? "person archived" : "people archived"}. Updates stay.`
                : <><strong>Import finished.</strong> {undoAvailable || undoBusy ? "Undo archives only the new people. Updates stay." : "The 10 seconds to undo this import have passed. Updates stay."}</>}
              {undoError && <p>{undoError}</p>}
              {" "}{batch.undo.archivedCount === null && (undoAvailable || undoBusy || undoError) && <button className="button" type="button" disabled={undoBusy} onClick={() => void undoImport()}>{undoBusy ? "Undoing…" : undoError ? "Check Undo" : "Undo"}</button>}
            </Notice>
          </div>}
          {pollError && <Notice type="error">{pollError} {lastChecked && <span>Last checked: {batchDate(lastChecked)}.</span>} <button type="button" className="button" onClick={() => setPollVersion(value => value + 1)}>Retry status check</button></Notice>}
          {!terminal(batch.status) && <progress className="import-results-progress" aria-label="Contact import completion" max={100} value={batch.progress} />}
          <p><strong>{batch.processedRows.toLocaleString()} of {batch.totalRows.toLocaleString()}</strong> rows processed · {batch.progress}%</p>
          <div className="import-summary-grid result"><div><strong>{batch.createdCount}</strong><span>Created</span></div><div><strong>{batch.mergedCount + batch.replacedCount}</strong><span>Updated</span></div><div><strong>{batch.skippedCount}</strong><span>Skipped</span></div><div className={batch.failedCount ? "failed" : ""}><strong>{batch.failedCount}</strong><span>Failed</span></div></div>
          {batch.errorSummary && <Notice type={batch.status === "FAILED" ? "error" : "info"}>{batch.errorSummary}</Notice>}
          {batch.failedCount > 0 && <div className="import-error-actions"><button className="button" type="button" onClick={downloadErrors}>Download error CSV</button>{table && terminal(batch.status) && <button className="button" type="button" disabled={busy || undoBusy} onClick={() => void queueImport(true)}>Retry failed rows</button>}</div>}
          {!table && batch.failedCount > 0 && <p className="notice info">To retry after reopening this page, download the error CSV, use its row numbers to make a file containing only failed rows from your original file, then choose Import another file. Review the duplicate decisions before importing again.</p>}
          <div className="import-result-list">{batch.results.filter((result) => result.status === "FAILED").slice(0, 20).map((result) => <div key={result.rowId}><strong>Row {result.sourceRow}</strong><span>{result.message}</span></div>)}</div>
          <div className="import-stage-actions import-results-actions">{(!terminal(batch.status) || (batch.undo?.archivedCount ? 0 : batch.createdCount) + batch.mergedCount + batch.replacedCount > 0) && <Link className="button primary" href={`/contacts?importBatch=${encodeURIComponent(batch.id)}`}>View imported Contacts</Link>}{!terminal(batch.status) && <button className="button danger" type="button" disabled={busy} onClick={() => void cancelBatch()}>{busy ? "Canceling…" : "Cancel import"}</button>}<button className="text-button" type="button" disabled={undoBusy} onClick={reset}>Import another file</button></div>
        </section>
      )}

      {recentBatches.length > 0 && (
        <section className="card import-stage">
          <div className="import-stage-heading"><div><h2>Recent imports</h2><p>Resume progress, review errors, or confirm completed batches.</p></div></div>
          <div className="import-result-list">{recentBatches.map((item) => <button type="button" className="button contact-method-row" key={item.id} disabled={undoBusy} onClick={() => { setBatch(item); setStage("RESULTS"); requestFocus("heading"); }}><span><strong>{item.sourceFileName || "Contact import"}</strong><small>{batchDate(item.createdAt)} · {item.processedRows}/{item.totalRows} rows</small></span><span className="status-pill">{importStatusLabel(item.status, item.createdCount + item.mergedCount + item.replacedCount)}</span></button>)}</div>
        </section>
      )}
      {confirmDialog}
    </div>
  );
}
