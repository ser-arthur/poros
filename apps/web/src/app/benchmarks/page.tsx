import type { Metadata } from "next";
import { Benchmarks } from "@/components/benchmarks";

export const metadata: Metadata = {
  title: "Benchmarks · Poros",
  description: "Nine tests rerun in your browser: published studies of real fields, a separate Python implementation and exact answers.",
};

export default function Page() {
  return <Benchmarks />;
}
