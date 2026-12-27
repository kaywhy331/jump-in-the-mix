import { describe, expect, it } from "vitest";
import { contactCompany, contactLabel, matchesContact } from "./contact-identity";

describe("contact identities", () => {
  it("keeps name-only and company-only labels to one line", () => {
    for (const company of [undefined, null, "", "   ", "  harbor   GROUP "]) {
      const contact = { displayName: "Harbor Group", company };
      expect(contactCompany(contact)).toBeNull();
      expect(contactLabel(contact)).toBe("Harbor Group");
    }
  });

  it("can distinguish people without changing the name used for messages", () => {
    const contact = Object.freeze({ displayName: "Sam Rivera", company: "  Cedar Lane Homes " });
    expect(contactLabel(contact)).toBe("Sam Rivera · Cedar Lane Homes");
    expect(contactLabel({ contactName: "Sam Rivera", company: "Harbor Group" })).toBe("Sam Rivera · Harbor Group");
    expect(matchesContact(contact, " CEDAR  lane ")).toBe(true);
    expect(matchesContact(contact, "rivera")).toBe(true);
    expect(matchesContact(contact, "group")).toBe(false);
    expect(contact.displayName).toBe("Sam Rivera");
  });
});
