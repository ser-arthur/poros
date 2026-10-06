import type { Metadata } from "next";
import { Benchmarks } from "@/components/benchmarks";

export const metadata: Metadata = {
  title: "Benchmarks · Poros",
  description: "Ten fixtures check the Poros engine against exact answers, an independent NumPy reference and published studies, live in your browser.",
};

export default function Page() {
  return <Benchmarks />;
}
