import Link from "next/link";
import type { ReactNode } from "react";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { BrandTerms } from "@/components/BrandTermsHelp";
import { ClosesOnFollow } from "@/components/ClosesOnSubmit";
import { Sheet } from "@/components/Sheet";

const TABS = [
  { key: "mixes", href: "/mixes", label: "My Mixes", icon: "mixes" },
  { key: "mega", href: "/mixes/mega", label: "Mega-Mixes", icon: "journey" },
  { key: "marketplace", href: "/marketplace", label: "Marketplace", icon: "store" }
] as const;
export type MixLibraryLink = { href: string; icon: AppIconName; label: string };

const links = (items: MixLibraryLink[]) => <ClosesOnFollow><nav className="contact-tools-links">{items.map(item => <Link href={item.href} key={item.href}><AppIcon name={item.icon} />{item.label}</Link>)}</nav></ClosesOnFollow>;

/** The one row of tabs a Mix library page has. */
export function MixLibraryTabs({ current }: { current: (typeof TABS)[number]["key"] }) {
  return <nav className="mix-library-tabs" aria-label="Mix collection">{TABS.map(tab => <Link href={tab.href} key={tab.key} aria-current={tab.key === current ? "page" : undefined}><AppIcon name={tab.icon} />{tab.label}</Link>)}</nav>;
}

/**
 * The top of every Mix library page (JITM-07 §2.18): the name, one main button, and one row of tabs. What else the page
 * can do is in its "More" sheet, and every way to narrow the list is in Filter, so the tabs are the only row of choices.
 */
export function MixLibraryHeader({ current, demo, add, quiet = false, addExtra, tools = [], children }: { current: (typeof TABS)[number]["key"]; demo?: boolean; add?: MixLibraryLink[]; /** The page has another main button, such as an empty list's. */ quiet?: boolean; addExtra?: ReactNode; tools?: MixLibraryLink[]; children?: ReactNode }) {
  return <>
    <header className="mix-directory-header"><h1>Mixes</h1>{!demo && <div className="mix-directory-actions">
      <Sheet trigger={<button className="icon-button" type="button" aria-label="More Mix tools" title="More Mix tools"><AppIcon name="more" /></button>} title="Mix tools">
        {tools.length > 0 && links(tools)}
        {children}
        <details className="workflow-options"><summary>What these words mean</summary><BrandTerms /></details>
      </Sheet>
      {add && <Sheet trigger={<button className={`button${quiet ? "" : " primary"}`} type="button" aria-label="Add a Mix"><AppIcon name="plus" />Add a Mix</button>} title="Add a Mix">
        {links(add)}
        {addExtra}
      </Sheet>}
    </div>}</header>
    {!demo && <MixLibraryTabs current={current} />}
  </>;
}
