import Link from "next/link";
import { AppIcon, type AppIconName } from "@/components/AppIcon";

/** One row of a settings list: its destination's icon, its name, and what is saved there now. The whole row opens it. */
export function SettingsRow({ href, title, value, icon, id, className = "" }: { href: string; title: string; value: string; icon: AppIconName; id?: string; className?: string }) {
  return <Link className={`settings-hub-card ${className}`.trim()} href={href} id={id}>
    <span className="settings-hub-icon"><AppIcon name={icon} /></span>
    <span className="settings-hub-copy"><strong>{title}</strong><small>{value}</small></span>
    <span className="settings-row-chevron" aria-hidden="true"><AppIcon name="chevronRight" /></span>
  </Link>;
}
