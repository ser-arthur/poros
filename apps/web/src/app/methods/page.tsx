import type { Metadata } from "next";
import { Methods } from "@/components/methods";

export const metadata: Metadata = {
  title: "Methods · Poros",
  description: "Every formula, constant, percentile definition and source behind the Poros volumetrics engine.",
};

export default function Page() {
  return <Methods />;
}
