"use client";

import { useState } from "react";
import { AppIcon } from "@/components/AppIcon";

type RecordValue = { name: string; value: string };

type Props = {
  fieldName: string;
  /** Leave the heading out where the page already names the list. */
  title?: string;
  description?: string;
  initial: RecordValue[];
  maximum: number;
  nameLabel?: string;
  valueLabel?: string;
  addLabel?: string;
};

export function RepeatableProfileRecords({ fieldName, title, description, initial, maximum, nameLabel = "Name", valueLabel = "Value", addLabel = "Add record" }: Props) {
  const [rows, setRows] = useState<RecordValue[]>(initial.length ? initial : [{ name: "", value: "" }]);
  const move = (index: number, direction: -1 | 1) => setRows((current) => { const next = [...current]; const target = index + direction; if (target < 0 || target >= next.length) return current; [next[index], next[target]] = [next[target], next[index]]; return next; });
  return <section className="repeatable-profile-records">
    {title && <div><h3>{title}</h3><p>{description}</p></div>}
    <input type="hidden" name={fieldName} value={JSON.stringify(rows.filter((row) => row.name.trim() || row.value.trim()))} />
    <div className="repeatable-profile-list">{rows.map((row, index) => <div className="repeatable-profile-row" key={index}>
      <label className="field"><span>{nameLabel}</span><input value={row.name} onChange={(event) => setRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} aria-label={`${nameLabel} ${index + 1}`} /></label>
      <label className="field"><span>{valueLabel}</span><input value={row.value} onChange={(event) => setRows((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, value: event.target.value } : item))} aria-label={`${valueLabel} ${index + 1}`} /></label>
      <div className="repeatable-profile-actions">
        {rows.length > 1 && <>
          <button className="icon-button small" type="button" onClick={() => move(index, -1)} disabled={!index} aria-label={`Move ${row.name || `record ${index + 1}`} up`}><AppIcon name="arrowUp" /></button>
          <button className="icon-button small" type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label={`Move ${row.name || `record ${index + 1}`} down`}><AppIcon name="arrowDown" /></button>
        </>}
        {(rows.length > 1 || row.name.trim() || row.value.trim()) && <button className="button small" type="button" onClick={() => setRows((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${row.name || `record ${index + 1}`}`}>Remove</button>}
      </div>
    </div>)}</div>
    {rows.length < maximum && <button className="button" type="button" onClick={() => setRows((current) => [...current, { name: "", value: "" }])}>{addLabel}</button>}
  </section>;
}
