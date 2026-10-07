import { Landing } from "@/components/landing";
import { landingData } from "@/lib/landing";

export default function Page() {
  return <Landing data={landingData()} />;
}
