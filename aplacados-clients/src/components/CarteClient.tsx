"use client";
import Link from "next/link";
import { Phone, MessageCircle, BellRing } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Client } from "@/lib/types";
import { cx, etatRelance, lienTel, lienWhatsApp, numeroWhatsApp, quand } from "@/lib/utils";
import { Avatar, PastilleStatut } from "./ui";

export function CarteClient({ c, index = 0 }: { c: Client; index?: number }) {
  const { noterContact } = useStore();
  const etat = etatRelance(c);
  const wa = numeroWhatsApp(c);
  return (
    <div className="verre carte flex items-center gap-3 p-3 pl-3.5 entre" style={{ animationDelay: `${Math.min(index, 12) * 25}ms` }}>
      <Link href={`/client/?id=${c.id}`} className="appui flex min-w-0 flex-1 items-center gap-3 no-underline text-inherit">
        <Avatar nom={c.nom} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16.5px] font-semibold">{c.nom}</div>
          <div className="t2 truncate text-[14px]">{[c.societe, c.ville, c.type_projet].filter(Boolean).join(" · ") || "—"}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <PastilleStatut statut={c.statut} />
            {c.prochaine_relance && (
              <span className={cx("inline-flex items-center gap-1 text-[12.5px] font-semibold", etat === "retard" ? "text-[var(--rouge)]" : etat === "aujourdhui" ? "text-[#C77700]" : "t2")}>
                <BellRing size={13} />{quand(c.prochaine_relance)}
              </span>
            )}
          </div>
        </div>
      </Link>
      <div className="flex shrink-0 gap-2">
        {c.telephone && <a href={lienTel(c.telephone)} onClick={() => noterContact(c.id, "appel")} className="btn btn-verre btn-rond appui" aria-label={`Appeler ${c.nom}`}><Phone size={18} /></a>}
        {wa && <a href={lienWhatsApp(wa)} target="_blank" rel="noopener" onClick={() => noterContact(c.id, "whatsapp")} className="btn btn-verre btn-rond appui text-[#128C4A]" aria-label={`WhatsApp ${c.nom}`}><MessageCircle size={18} /></a>}
      </div>
    </div>
  );
}
