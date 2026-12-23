"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { QuickAddButton } from "@/components/QuickAdd";
import { Sheet } from "@/components/Sheet";
import { NAV_LINKS } from "@/lib/app-navigation";

const accountLinks = [
  { href: "/settings", label: "Settings", icon: "settings" },
  { href: "/help", label: "Help", icon: "help" }
] as const;

export function AccountControl({ userName, children }: { userName: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return <Sheet
    key={pathname}
    trigger={<button className="button small sidebar-account-trigger" type="button" aria-label={userName}
      aria-haspopup="dialog" aria-current={pathname === "/account" || pathname.startsWith("/account/") ? "page" : undefined}>
      <AppIcon name="profile" /><span>{userName}</span>
    </button>}
    title="Account"
    className="account-sheet"
  >{children}</Sheet>;
}

export function AccountNav() {
  const pathname = usePathname();
  return <nav className="sidebar-utilities" aria-label="Account and help">
    {accountLinks.map(({ href, label, icon }) => <Link key={href} href={href} aria-label={label}
      aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}>
      <AppIcon name={icon} />{label}
    </Link>)}
  </nav>;
}

export type DemoSection = "/jumps" | "/contacts" | "/mixes";
export type DemoNavigation = { active: DemoSection; navigate: (section: DemoSection) => void };

export function Nav({ quickAdd = true, demo }: { quickAdd?: boolean; demo?: DemoNavigation }) {
  const route = usePathname();
  const pathname = demo?.active ?? route;
  return (
    <nav className="app-nav" aria-label="Primary navigation">
      {NAV_LINKS.map(({ href, label, icon, kind }, index) => {
        const active = pathname === href || pathname.startsWith(`${href}/`) || (href === "/mixes" && (pathname.startsWith("/templates") || pathname === "/marketplace")) || (href === "/more" && ["/settings", "/account", "/help", "/admin", "/calendar", "/journey"].some(root => pathname === root || pathname.startsWith(`${root}/`)));
        const content = <><AppIcon name={icon as AppIconName} /><span>{label}</span></>;
        const className = `nav-link nav-${kind}${href === "/more" ? " nav-more" : ""}${active ? " active" : ""}`;
        if (demo) {
          if (href !== "/jumps" && href !== "/contacts" && href !== "/mixes") return null;
          return <span key={href}><button type="button" className={className} aria-current={active ? "page" : undefined} onClick={() => demo.navigate(href)}>{content}</button></span>;
        }
        return <span className={kind === "desktop" ? "nav-desktop-item" : index === 2 ? "nav-with-quick-add" : undefined} key={href}>{index === 2 && quickAdd && <QuickAddButton mobile />}<Link href={href} aria-current={active ? "page" : undefined} className={className}>{content}</Link></span>;
      })}
    </nav>
  );
}
