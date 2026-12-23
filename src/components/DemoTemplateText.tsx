import { parseDraftSource } from "@/lib/draft-segments";

export function DemoTemplateText({ source }: { source: string }) {
  return parseDraftSource(source, {}).map((part, index) => part.kind === "text"
    ? part.text
    : <span className="mix-preview-token" key={index}>{part.token.slice(2, -2)}</span>);
}
