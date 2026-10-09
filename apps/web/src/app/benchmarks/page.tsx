import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";
import { Benchmarks } from "@/components/benchmarks";

export const metadata: Metadata = pageMetadata(
  "Benchmarks · Poros",
  "Nine tests rerun in your browser: published studies of real fields, a separate Python implementation and exact answers.",
);

export default function Page() {
  return <Benchmarks />;
}
