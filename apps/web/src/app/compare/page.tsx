import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";
import { Compare } from "@/components/compare";

export const metadata: Metadata = pageMetadata(
  "Compare scenarios · Poros",
  "Overlay the exceedance curves of up to four oil-in-place cases and compare their percentiles side by side.",
);

export default function Page() {
  return <Compare />;
}
