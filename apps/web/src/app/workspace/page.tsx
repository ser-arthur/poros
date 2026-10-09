import type { Metadata } from "next";
import { pageMetadata } from "@/lib/meta";
import { Workspace } from "@/components/workspace";

export const metadata: Metadata = pageMetadata(
  "Workspace · Poros",
  "Edit a volumetrics case, run it in your browser and read P90, P50 and P10 with their confidence intervals, sensitivity and convergence.",
);

export default function Page() {
  return <Workspace />;
}
