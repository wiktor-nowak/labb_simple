"use client";

import Link from "next/link";
import { useState } from "react";
import { FULL_EQUIPMENT_LIST_URL } from "../lib/equipment";
import PricingDialog from "./PricingDialog";

type StudioActionsProps = {
  showEquipmentList?: boolean;
};

export default function StudioActions({
  showEquipmentList = true,
}: StudioActionsProps) {
  const [pricingOpen, setPricingOpen] = useState(false);

  return (
    <>
      <div className="mt-16 flex flex-wrap gap-4">
        <Link
          href="/kalendarz"
          className="inline-flex items-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90"
        >
          Zarezerwuj
        </Link>
        <button
          type="button"
          onClick={() => setPricingOpen(true)}
          className="inline-flex cursor-pointer items-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90"
        >
          Cennik
        </button>
        {showEquipmentList && (
          <a
            href={FULL_EQUIPMENT_LIST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-[7px] border border-line-strong px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-white/5"
          >
            Zobacz pełną listę sprzętu
          </a>
        )}
      </div>

      <PricingDialog open={pricingOpen} onClose={() => setPricingOpen(false)} />
    </>
  );
}
