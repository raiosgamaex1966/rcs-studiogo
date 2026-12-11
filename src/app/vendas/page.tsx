"use client";

import { useRouter } from "next/navigation";
import { SalesPage } from "@/components/SalesPage";

export default function VendasRoutePage() {
  const router = useRouter();
  return (
    <SalesPage
      onOpenLogin={() => router.push("/")}
      onTrialStarted={() => router.push("/")}
    />
  );
}
