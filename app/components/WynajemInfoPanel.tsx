"use client";

import { useState } from "react";
import { iconButtonClass } from "./icons/iconButtonClass";
import { WhatsAppIcon } from "./icons/SocialIcons";
import PricingDialog from "./PricingDialog";
import { WHATSAPP_HREF } from "../lib/contact";
import Image from "next/image";

/**
 * The logo asset here is already colour, rendered straight via next/image —
 * no SVG mask/filter trick needed (that approach was for recolouring a
 * black-line-art PNG and is no longer necessary now that a pre-coloured
 * export exists).
 */
export default function WynajemInfoPanel() {
  const [pricingOpen, setPricingOpen] = useState(false);

  return (
    <div className="flex flex-col gap-8 rounded-2xl border border-line bg-surface p-6 tablet:p-8">
      <div className="flex justify-center">
        <Image
          src={"/images/LABB_Alpha_color_Medium.png"}
          alt="LABB Studio"
          width={256}
          height={256}
          className={"top-0 h-80 w-80 object-contain"}
        />
      </div>

      <div>
        <p className="font-mono text-xs tracking-[0.2em] text-faint uppercase">
          Godziny otwarcia
        </p>
        <p className="mt-2 font-sans text-paper">
          Udostępniamy studio zgodnie z terminem i godziną rezerwacji, także w
          weekendy.
        </p>
        <p className="mt-4 font-mono text-xs tracking-[0.2em] text-faint uppercase">
          Godziny kontaktu
        </p>
        <p className="mt-2 font-sans text-paper">
          W tygodniu 10:00 – 18:00, w weekendy do 24h.
        </p>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => setPricingOpen(true)}
          className="inline-flex cursor-pointer items-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90"
        >
          Cennik
        </button>

        <a
          href={WHATSAPP_HREF}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp"
          className={`${iconButtonClass} hover:text-[#25D366]`}
        >
          <WhatsAppIcon className="relative h-7.5 w-7.5" />
        </a>
      </div>

      <PricingDialog open={pricingOpen} onClose={() => setPricingOpen(false)} />
    </div>
  );
}
