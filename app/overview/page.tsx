import type { Metadata } from "next";
import Overview from "./overview";

export const metadata: Metadata = {
  title: "Your dashboard · OpenFlow",
  description: "Continue your daily mission and see your saved practice progress.",
};

export default function OverviewPage() {
  return <Overview />;
}
