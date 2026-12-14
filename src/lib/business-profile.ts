export type ProfileRecord = { name: string; value: string };

/** The services a workspace saved: the repeatable records, or the five older fields for a profile saved before them. */
export function savedServices(profile: { products: unknown; product1: string | null; product2: string | null; product3: string | null; product4: string | null; product5: string | null } | null | undefined): ProfileRecord[] {
  const raw = profile?.products;
  if (Array.isArray(raw)) {
    return raw.flatMap((item) => item && typeof item === "object" && !Array.isArray(item)
      ? [{ name: String((item as Record<string, unknown>).name ?? ""), value: String((item as Record<string, unknown>).value ?? "") }]
      : []);
  }
  return [profile?.product1, profile?.product2, profile?.product3, profile?.product4, profile?.product5]
    .flatMap((value, index) => value ? [{ name: `Service ${index + 1}`, value }] : []);
}
