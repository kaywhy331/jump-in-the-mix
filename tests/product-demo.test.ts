import { describe, expect, it } from "vitest";
import { DEMO_CONTACT_DEFAULTS, DEMO_MARKER, DEMO_SCENARIOS, demoActionUrl, demoHandoff, demoQrPayload, isAppleMobile, personalizeDemoText, resolveDemoContact } from "../src/lib/product-demo";
import { HOME_DEMO_SITUATIONS, QUOTE_MIX, demoContact, demoDrafts } from "../src/lib/demo-workspace";

describe("personalized homepage demo", () => {
  it("fills one quote Mix for every client without putting job details into the drafts", () => {
    expect(QUOTE_MIX.text.message).toContain("{{First Name}}");
    expect(QUOTE_MIX.text.message).toContain("{{My First Name}}");
    expect(QUOTE_MIX.email.message).toContain("{{Email Signature}}");
    const templates = HOME_DEMO_SITUATIONS.map(contact => {
      const first = contact.person.split(" ")[0];
      const drafts = demoDrafts({ ...contact, context: "Private job notes" });
      const [text, email, call] = drafts;
      expect(text.message).toContain(`Hi ${first}, it’s Alex.`);
      expect(email.subject).toContain("Alex");
      expect(email.message).toMatch(/\nAlex$/);
      expect(call.message).toContain(first);
      expect(JSON.stringify(drafts)).not.toMatch(/{{|}}|Private job notes|kitchen|shelves|front door|\$850/i);
      return drafts.map(({ message, subject }) => ({ message: message.replaceAll(first, "CLIENT"), subject }));
    });
    expect(templates).toHaveLength(3);
    for (const template of templates) expect(template).toEqual(templates[0]);
    expect(HOME_DEMO_SITUATIONS.find(contact => contact.person === "Jordan Lee")?.context).toContain("front door");
  });

  it("falls back per field without overwriting other contact details", () => {
    const values = { name: "  Taylor Rivera  ", phone: " ", email: "", notes: "\n", senderName: "  Casey  " };
    expect(resolveDemoContact(values)).toEqual({ ...DEMO_CONTACT_DEFAULTS, name: "Taylor Rivera", senderName: "Casey" });
    expect(values.name).toBe("  Taylor Rivera  ");
  });

  it("personalizes all 13 beats in one pass without leaking notes", () => {
    const contact = { ...DEMO_CONTACT_DEFAULTS, name: "Taylor Rivera", senderName: "Casey", notes: "Private context only" };
    const steps = DEMO_SCENARIOS.flatMap(scenario => scenario.steps);
    expect(steps).toHaveLength(13);
    for (const step of steps) {
      const text = personalizeDemoText(step.message, contact);
      expect(text).toContain("Taylor");
      expect(text).not.toMatch(/Alex|Jamie|\{\{|Private context only/);
      if (step.channel !== "phone") expect(text).toContain("Casey");
    }
    expect(personalizeDemoText("Hi {{First Name}}, from {{Your Name}}", { ...contact, senderName: "{{First Name}} $&" })).toBe("Hi Taylor, from {{First Name}} $&");
  });

  it("uses the edited destination and encodes subject and message as separate values", () => {
    const contact = { phone: "(202) 555-0142", email: "taylor+demo@example.invalid" };
    const body = "Café & details? #1\n&bcc=another@example.invalid";
    const subject = "Quote & timing?";
    const email = new URL(demoActionUrl("email", subject, body, false, contact)!);
    expect(decodeURIComponent(email.pathname)).toBe(contact.email);
    expect([...email.searchParams.keys()]).toEqual(["subject", "body"]);
    expect(email.searchParams.get("subject")).toBe(`[DEMO] ${subject}`);
    // Mail bodies use CRLF line breaks (RFC 6068); the message text is otherwise unchanged.
    expect(email.searchParams.get("body")).toBe(`${DEMO_MARKER}\n\n${body}`.replaceAll("\n", "\r\n"));
    expect(demoActionUrl("email", "Two\nlines", "a\r\nb", false, contact)).toContain("subject=%5BDEMO%5D%20Two%20lines&body=");
    expect(demoActionUrl("phone", "", body, false, contact)).toBe("tel:+12025550142");
    expect(demoActionUrl("text", "", body, false, contact)).toBe(`sms:+12025550142?body=${encodeURIComponent(`${DEMO_MARKER}\n\n${body}`)}`);
    expect(demoActionUrl("text", "", body, true, contact)).toContain("sms:+12025550142&body=");
    expect(demoActionUrl("phone", "", "", false, { ...contact, phone: "+44 7700 900123" })).toBe("tel:+447700900123");
  });

  it("detects Apple mobile Messages separators, including iPadOS desktop mode", () => {
    expect(isAppleMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe(true);
    expect(isAppleMobile("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 0)).toBe(false);
    expect(isAppleMobile("Mozilla/5.0 (Linux; Android 14; Pixel 7)", "Linux armv8l", 5)).toBe(false);
  });

  it("builds all three native URLs from the visible fictional contact only", () => {
    const contact = demoContact(HOME_DEMO_SITUATIONS[0]);
    expect(demoActionUrl("phone", "", "notes stay on the page", false, contact)).toBe("tel:+12025550142");
    expect(demoActionUrl("email", "Hello", "Hi", false, contact)).toMatch(/^mailto:john\.rivera@example\.invalid\?subject=/);
    expect(demoActionUrl("text", "", "Hi", false, contact)).toMatch(/^sms:\+12025550142\?body=/);
  });

  it.each(["bad email", "a@example.invalid,b@example.invalid", "a@example.invalid?bcc=b@example.invalid", "a@example.invalid\r\nBcc: b@example.invalid"])("blocks malformed or multiple email recipients: %s", email => {
    expect(demoActionUrl("email", "", "", false, { ...DEMO_CONTACT_DEFAULTS, email })).toBeNull();
  });

  it.each(["123", "+1 202 555 0142?body=wrong", "555-CALL-NOW", "1234567890123456"])("blocks invalid phone destinations: %s", phone => {
    expect(demoActionUrl("phone", "", "", false, { ...DEMO_CONTACT_DEFAULTS, phone })).toBeNull();
  });
  it("builds the desktop scan codes: SMSTO with the marked draft, a call with the number only", () => {
    const contact = demoContact(HOME_DEMO_SITUATIONS[0]);
    expect(demoQrPayload("text", "Hi Alex:\r\nsee you", contact)).toBe(`SMSTO:+12025550142:${DEMO_MARKER}\n\nHi Alex:\nsee you`);
    expect(demoQrPayload("phone", "notes stay here", contact)).toBe("tel:+12025550142");
    expect(demoQrPayload("text", "Hi", { phone: "not a number" })).toBeNull();
  });
  it("opens texts and calls directly on phones and Macs, and shows a scan code on other computers", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
    expect(demoHandoff(mac, "MacIntel", 0, true)).toBe("direct");
    expect(demoHandoff(mac, "MacIntel", 5, false)).toBe("direct"); // iPad in desktop mode
    expect(demoHandoff("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone", 5, false)).toBe("direct");
    expect(demoHandoff("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", "Linux armv8l", 5, false)).toBe("direct");
    expect(demoHandoff("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32", 0, true)).toBe("scan");
    expect(demoHandoff("Mozilla/5.0 (X11; Linux x86_64)", "Linux x86_64", 0, true)).toBe("scan");
    expect(demoHandoff("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Win32", 10, false)).toBe("direct"); // touch-only
  });
});
