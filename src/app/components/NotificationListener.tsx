"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: "sale";
  time: string;
  read: boolean;
}

export default function NotificationListener() {
  const supabase = createClient();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [reconnectTick, setReconnectTick] = useState(0);

  useEffect(() => {
    async function initBusiness() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data: profile } = await supabase
          .from("profiles")
          .select("business_id")
          .eq("id", user.id)
          .single();

        if (profile?.business_id) {
          setBusinessId(profile.business_id);
        }
      } catch {
        // ignore if offline
      }
    }

    initBusiness();

    const handleOnlineRestored = () => {
      setReconnectTick((t) => t + 1);
      initBusiness();
    };

    window.addEventListener("booki:online-restored", handleOnlineRestored);
    return () => {
      window.removeEventListener("booki:online-restored", handleOnlineRestored);
    };
  }, [supabase]);

  useEffect(() => {
    if (!businessId) return;

    const salesChannel = supabase
      .channel(`realtime-sales-ui-${businessId}-${reconnectTick}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "store_sales",
          filter: `business_id=eq.${businessId}`,
        },
        (payload) => {
          const s = payload.new as any;
          const newNotification: AppNotification = {
            id: Date.now().toString(),
            title: "Nouvelle Commande 🛍️",
            message: `${s.client_name || "Client"} • ${Number(s.total_amount || 0).toFixed(2)} TND (${s.pickup_code || ""})`,
            type: "sale",
            time: "À l'instant",
            read: false,
          };

          window.dispatchEvent(
            new CustomEvent("booki:new-notification", { detail: newNotification })
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(salesChannel);
    };
  }, [businessId, reconnectTick, supabase]);

  return null;
}