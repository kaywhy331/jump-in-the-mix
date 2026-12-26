import type { Metadata } from "next";
import { DemoAccount } from "./DemoAccount";

export const metadata: Metadata = {
  title: { absolute: "Today · Alex’s demo · Jump in the Mix" },
  robots: { index: false, follow: false },
  formatDetection: { telephone: false, email: false, address: false }
};

// Keep the sample outside the authenticated app layout, even for existing members.
export default function DemoPage() {
  return <DemoAccount />;
}
