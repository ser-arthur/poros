import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";
import { Methods } from "@/components/methods";

export const metadata: Metadata = pageMetadata(
  "Methods · Poros",
  "Every formula, constant, percentile definition and source behind the Poros volumetrics engine.",
);

export default function Page() {
  return <Methods />;
}
