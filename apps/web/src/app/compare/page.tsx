import type { Metadata } from "next";
import { Compare } from "@/components/compare";

export const metadata: Metadata = {
  title: "Compare scenarios · Poros",
  description: "Overlay the exceedance curves of up to four oil-in-place cases and compare their percentiles side by side.",
};

export default function Page() {
  return <Compare />;
}
