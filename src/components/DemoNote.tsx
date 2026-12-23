import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";

// Keep the full explanation at one destination for every public demo CTA.
export function DemoNote({ showIcon = false }: { showIcon?: boolean }) {
  return <p className="hero-note"><Link className="text-link" href="/faq#demo">{showIcon && <AppIcon name="security" />}The demo sends nothing.</Link></p>;
}
