import type { Metadata } from "next";
import { Report } from "@/components/report";

export const metadata: Metadata = {
  title: "Report · Poros",
  description: "A printable report of one oil-in-place case: results, inputs, warnings and charts, with the link that reproduces them.",
  robots: { index: false },
};

export default function Page() {
  return <Report />;
}
