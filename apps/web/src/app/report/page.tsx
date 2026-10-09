import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";
import { Report } from "@/components/report";

export const metadata: Metadata = pageMetadata(
  "Report · Poros",
  "A printable report of one oil-in-place case: results, inputs, warnings and charts, with the link that reproduces them.",
  { robots: { index: false } },
);

export default function Page() {
  return <Report />;
}
