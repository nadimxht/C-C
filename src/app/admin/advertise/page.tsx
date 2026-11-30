"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  MessageSquare,
  CheckCircle2,
  Send,
  Sparkles,
  Megaphone,
  Copy,
  Tag,
  Plus,
  Trash2,
  RefreshCw,
  Wand2,
  Users,
  Download,
  ChevronRight,
  RotateCcw,
  UserPlus,
  Check,
  Crown,
  Clock,
  X,
} from "lucide-react";

interface PromoCode {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_purchase: number;
  expires_at: string | null;
  is_active: boolean;
}

interface AudienceContact {
  id: string;
  name: string;
  phone: string;
  waDigits: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
  isManual?: boolean;
}

const AD_PRESETS = [
  {
    label: "New Drop",
    title: "✨ Nouvelle Collection Disponible !",
    discount: "Découvrez nos nouvelles pièces en édition limitée",
    validUntil: "dès maintenant en boutique et en ligne",
  },
  {
    label: "Vente Flash / Soldes",
    title: "🔥 Vente Flash Weekend !",
    discount: "-20% sur toute la collection",
    validUntil: "jusqu'à dimanche minuit",
  },
  {
    label: "Restock",
    title: "⚡ Vos Pièces Favorites sont de Retour !",
    discount: "Quantités limitées sur nos best-sellers",
    validUntil: "jusqu'à épuisement du stock",
  },
  {
    label: "Vente Privée VIP",
    title: "👑 Accès Avant-Première VIP",
    discount: "Profitez de nos nouveautés avant tout le monde",
    validUntil: "pendant 48h seulement",
  },
];

function normalizePhoneToE164(raw?: string | null): {
  phone: string;
  waDigits: string;
} | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase().includes("sur place")) return null;

  let cleaned = trimmed.replace(/[\s().-]/g, "");
  if (cleaned.startsWith("00")) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 8) return null;

  let phone = "";
  if (cleaned.startsWith("+")) {
    phone = `+${digits}`;
  } else if (digits.length === 8) {
    // Numéro tunisien local à 8 chiffres -> +216 par défaut
    phone = `+216${digits}`;
  } else if (digits.startsWith("216") && digits.length === 11) {
    phone = `+${digits}`;
  } else {
    phone = `+${digits}`;
  }

  return {
    phone,
    waDigits: phone.replace(/\D/g, ""),
  };
}

function getFirstName(fullName: string): string {
  const clean = fullName.trim();
  if (
    !clean ||
    clean.toLowerCase() === "client comptoir" ||
    clean.toLowerCase() === "client"
  ) {
    return "";
  }
  return clean.split(/\s+/)[0];
}

export default function WhatsAppAdsAdminPage() {
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<"broadcast" | "promos">("broadcast");
  const [origin, setOrigin] = useState("");

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState("Notre Boutique");
  const [brandSlug, setBrandSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Broadcast Ad Builder
  const [promoTitle, setPromoTitle] = useState(AD_PRESETS[0].title);
  const [discount, setDiscount] = useState(AD_PRESETS[0].discount);
  const [validUntil, setValidUntil] = useState(AD_PRESETS[0].validUntil);
  const [selectedPromoIdForAd, setSelectedPromoIdForAd] = useState<string>("");
  const [includeStoreLink, setIncludeStoreLink] = useState(true);
  const [personalizeGreeting, setPersonalizeGreeting] = useState(true);
  const [promoCopied, setPromoCopied] = useState(false);

  // Audience & Smart Queue
  const [salesContacts, setSalesContacts] = useState<AudienceContact[]>([]);
  const [manualContacts, setManualContacts] = useState<AudienceContact[]>([]);
  const [audienceSegment, setAudienceSegment] = useState<
    "all" | "vip" | "recent"
  >("all");
  const [audienceSearch, setAudienceSearch] = useState("");
  const [sentContactIds, setSentContactIds] = useState<string[]>([]);
  const [sendMode, setSendMode] = useState<"queue" | "broadcast">("queue");

  // Add manual contact form
  const [showAddContact, setShowAddContact] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");

  // Promo Codes
  const [promoList, setPromoList] = useState<PromoCode[]>([]);
  const [promoFilter, setPromoFilter] = useState<"all" | "active">("all");
  const [newCode, setNewCode] = useState("");
  const [newDiscountType, setNewDiscountType] = useState<"percent" | "fixed">(
    "percent"
  );
  const [newDiscountValue, setNewDiscountValue] = useState("");
  const [newMinPurchase, setNewMinPurchase] = useState("");
  const [newExpiresAt, setNewExpiresAt] = useState("");
  const [creatingPromo, setCreatingPromo] = useState(false);
  const [promoToDelete, setPromoToDelete] = useState<PromoCode | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    loadData(false);
  }, []);

  async function loadData(isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("business_id, businesses(name)")
      .eq("id", user.id)
      .single();

    if (!profile?.business_id) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const bId = profile.business_id;
    setBusinessId(bId);

    if (profile.businesses && (profile.businesses as any).name) {
      setBrandName((profile.businesses as any).name);
    }

    const { data: settingsRes } = await supabase
      .from("business_settings")
      .select("slug, name")
      .eq("business_id", bId)
      .maybeSingle();

    if (settingsRes?.slug) setBrandSlug(settingsRes.slug);
    if (settingsRes?.name) setBrandName(settingsRes.name);

    await Promise.all([fetchPromoCodes(bId), fetchAudienceFromSales(bId)]);

    // Restore manual VIP contacts & sent progress from localStorage
    try {
      const savedManual = localStorage.getItem(`wa_manual_contacts_${bId}`);
      if (savedManual) setManualContacts(JSON.parse(savedManual));

      const savedSent = localStorage.getItem(`wa_sent_queue_${bId}`);
      if (savedSent) setSentContactIds(JSON.parse(savedSent));
    } catch {
      // ignore storage errors
    }

    setLoading(false);
    setRefreshing(false);
    if (isManualRefresh) {
      toast.success("Données et contacts actualisés.");
    }
  }

  async function fetchPromoCodes(bId: string) {
    const { data, error } = await supabase
      .from("promo_codes")
      .select("*")
      .eq("business_id", bId)
      .order("created_at", { ascending: false });

    if (!error && data) {
      setPromoList(data);
    }
  }

  async function fetchAudienceFromSales(bId: string) {
    const { data, error } = await supabase
      .from("store_sales")
      .select("client_name, client_phone, total_amount, status, created_at")
      .eq("business_id", bId)
      .neq("status", "canceled")
      .order("created_at", { ascending: false });

    if (error || !data) return;

    const map = new Map<string, AudienceContact>();

    for (const row of data) {
      const norm = normalizePhoneToE164(row.client_phone);
      if (!norm) continue;

      const existing = map.get(norm.waDigits);
      const rowName = (row.client_name || "").trim();
      const amount = Number(row.total_amount) || 0;

      if (!existing) {
        map.set(norm.waDigits, {
          id: norm.waDigits,
          name: rowName || "Client(e)",
          phone: norm.phone,
          waDigits: norm.waDigits,
          orderCount: 1,
          totalSpent: amount,
          lastOrderAt: row.created_at,
        });
      } else {
        existing.orderCount += 1;
        existing.totalSpent += amount;
        if (
          rowName &&
          rowName.toLowerCase() !== "client comptoir" &&
          existing.name.toLowerCase() === "client comptoir"
        ) {
          existing.name = rowName;
        }
      }
    }

    setSalesContacts(Array.from(map.values()));
  }

  // Merge sales contacts + manually added contacts without duplicates
  const allContacts = useMemo(() => {
    const merged = new Map<string, AudienceContact>();
    for (const c of salesContacts) {
      merged.set(c.waDigits, c);
    }
    for (const m of manualContacts) {
      if (!merged.has(m.waDigits)) {
        merged.set(m.waDigits, m);
      }
    }
    return Array.from(merged.values());
  }, [salesContacts, manualContacts]);

  const vipContacts = useMemo(
    () =>
      allContacts.filter(
        (c) => c.orderCount >= 2 || c.totalSpent >= 150 || c.isManual
      ),
    [allContacts]
  );

  const recentContacts = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 3600 * 1000;
    return allContacts.filter(
      (c) => new Date(c.lastOrderAt).getTime() >= thirtyDaysAgo
    );
  }, [allContacts]);

  const filteredAudience = useMemo(() => {
    const base =
      audienceSegment === "vip"
        ? vipContacts
        : audienceSegment === "recent"
        ? recentContacts
        : allContacts;

    const q = audienceSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [allContacts, vipContacts, recentContacts, audienceSegment, audienceSearch]);

  const sentSet = useMemo(() => new Set(sentContactIds), [sentContactIds]);

  const nextPendingContact = useMemo(
    () => filteredAudience.find((c) => !sentSet.has(c.id)) || null,
    [filteredAudience, sentSet]
  );

  const sentInCurrentSegment = useMemo(
    () => filteredAudience.filter((c) => sentSet.has(c.id)).length,
    [filteredAudience, sentSet]
  );

  function saveSentIds(nextIds: string[]) {
    setSentContactIds(nextIds);
    if (businessId) {
      try {
        localStorage.setItem(
          `wa_sent_queue_${businessId}`,
          JSON.stringify(nextIds)
        );
      } catch {
        // ignore
      }
    }
  }

  function handleAddManualContact(e: React.FormEvent) {
    e.preventDefault();
    const norm = normalizePhoneToE164(manualPhone);
    if (!norm) {
      toast.error("Entrez un numéro valide (ex: 22 123 456).");
      return;
    }
    const cleanName = manualName.trim() || "Client VIP";
    const entry: AudienceContact = {
      id: norm.waDigits,
      name: cleanName,
      phone: norm.phone,
      waDigits: norm.waDigits,
      orderCount: 0,
      totalSpent: 0,
      lastOrderAt: new Date().toISOString(),
      isManual: true,
    };

    const nextManual = [
      entry,
      ...manualContacts.filter((c) => c.waDigits !== norm.waDigits),
    ];
    setManualContacts(nextManual);
    if (businessId) {
      try {
        localStorage.setItem(
          `wa_manual_contacts_${businessId}`,
          JSON.stringify(nextManual)
        );
      } catch {
        // ignore
      }
    }
    setManualName("");
    setManualPhone("");
    setShowAddContact(false);
    toast.success(`${cleanName} ajouté à votre liste !`);
  }

  const activePromoList = useMemo(() => {
    const now = new Date();
    return promoList.filter((p) => {
      const expired = p.expires_at && new Date(p.expires_at) < now;
      return p.is_active && !expired;
    });
  }, [promoList]);

  const displayedPromoList = useMemo(() => {
    if (promoFilter === "active") return activePromoList;
    return promoList;
  }, [promoList, activePromoList, promoFilter]);

  function handleGenerateRandomCode() {
    const prefixes = ["VIP", "STYLE", "SUMMER", "WINTER", "DROP"];
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const digits = Math.floor(10 + Math.random() * 89);
    setNewCode(`${prefix}${digits}`);
  }

  async function handleCreatePromo(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId || !newCode.trim() || !newDiscountValue) return;
    setCreatingPromo(true);

    const { error } = await supabase.from("promo_codes").insert([
      {
        business_id: businessId,
        code: newCode.trim().toUpperCase(),
        discount_type: newDiscountType,
        discount_value: Math.max(0, parseFloat(newDiscountValue) || 0),
        min_purchase: newMinPurchase ? Math.max(0, parseFloat(newMinPurchase)) : 0,
        expires_at: newExpiresAt
          ? new Date(`${newExpiresAt}T23:59:59`).toISOString()
          : null,
        is_active: true,
      },
    ]);

    setCreatingPromo(false);
    if (error) {
      toast.error("Erreur lors de la création du code : " + error.message);
    } else {
      toast.success("Code promo créé !");
      setNewCode("");
      setNewDiscountValue("");
      setNewMinPurchase("");
      setNewExpiresAt("");
      fetchPromoCodes(businessId);
    }
  }

  async function confirmDeletePromo() {
    if (!businessId || !promoToDelete) return;
    const id = promoToDelete.id;
    const { error } = await supabase
      .from("promo_codes")
      .delete()
      .eq("id", id)
      .eq("business_id", businessId);

    setPromoToDelete(null);
    if (error) {
      toast.error("Erreur : " + error.message);
    } else {
      toast.success("Code promo supprimé.");
      if (selectedPromoIdForAd === id) setSelectedPromoIdForAd("");
      fetchPromoCodes(businessId);
    }
  }

  async function handleTogglePromo(promo: PromoCode) {
    if (!businessId) return;
    const { error } = await supabase
      .from("promo_codes")
      .update({ is_active: !promo.is_active })
      .eq("id", promo.id)
      .eq("business_id", businessId);

    if (error) {
      toast.error("Erreur : " + error.message);
    } else {
      fetchPromoCodes(businessId);
    }
  }

  function handleCopyPromoCode(code: string) {
    navigator.clipboard.writeText(code);
    toast.success(`Code "${code}" copié !`);
  }

  const storeUrl = brandSlug ? `${origin}/store/${brandSlug}` : "";
  const linkedPromo = activePromoList.find((p) => p.id === selectedPromoIdForAd);

  function buildMessageForClient(contactName?: string): string {
    const first =
      personalizeGreeting && contactName ? getFirstName(contactName) : "";
    const greeting = first ? `Bonjour ${first} 👋\n\n` : "";

    return `${greeting}✨ *${brandName}* ✨\n\n${promoTitle}\n\n${discount} (${validUntil}).${
      linkedPromo
        ? `\n\n🎁 Code promo : *${linkedPromo.code}* (-${linkedPromo.discount_value}${
            linkedPromo.discount_type === "percent" ? "%" : " TND"
          })`
        : ""
    }${
      includeStoreLink && storeUrl
        ? `\n\n🛍️ Commandez en ligne :\n${storeUrl}`
        : ""
    }\n\nÀ très vite ! 🖤`;
  }

  const previewMessage = buildMessageForClient(
    nextPendingContact?.name || "Sarra"
  );
  const genericBroadcastMessage = buildMessageForClient();

  function handleCopyBroadcast() {
    navigator.clipboard.writeText(genericBroadcastMessage);
    setPromoCopied(true);
    toast.success("Message copié ! Collez-le dans votre liste de diffusion WhatsApp.");
    setTimeout(() => setPromoCopied(false), 3000);
  }

  function handleSendToContact(contact: AudienceContact) {
    const personalized = buildMessageForClient(contact.name);
    window.open(
      `https://wa.me/${contact.waDigits}?text=${encodeURIComponent(
        personalized
      )}`,
      "_blank",
      "noopener,noreferrer"
    );

    if (!sentSet.has(contact.id)) {
      saveSentIds([...sentContactIds, contact.id]);
    }
  }

  function handleToggleSentManual(contactId: string) {
    if (sentSet.has(contactId)) {
      saveSentIds(sentContactIds.filter((id) => id !== contactId));
    } else {
      saveSentIds([...sentContactIds, contactId]);
    }
  }

  function handleResetQueue() {
    saveSentIds([]);
    toast.success("Liste d'envoi réinitialisée pour une nouvelle campagne !");
  }

  function handleDownloadVcf() {
    if (filteredAudience.length === 0) {
      toast.error("Aucun contact à exporter dans ce filtre.");
      return;
    }

    const safePrefix =
      brandName.replace(/[^\w\sÀ-ÿ-]/g, "").trim() || "Boutique";

    const vcards = filteredAudience
      .map((c) => {
        const displayName = `${safePrefix} - ${c.name}`;
        return [
          "BEGIN:VCARD",
          "VERSION:3.0",
          `FN:${displayName}`,
          `N:;${displayName};;;`,
          `TEL;TYPE=CELL:${c.phone}`,
          `NOTE:Client ${safePrefix}`,
          "END:VCARD",
        ].join("\r\n");
      })
      .join("\r\n");

    const blob = new Blob([vcards], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safePrefix
      .toLowerCase()
      .replace(/\s+/g, "-")}-clients-whatsapp.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success(
      `${filteredAudience.length} contact(s) téléchargé(s) ! Ouvrez le fichier sur votre téléphone.`
    );
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-24 bg-slate-200/80 rounded-3xl" />
        <div className="bg-white rounded-3xl border border-slate-100 h-96" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-14 font-sans">
      {/* EN-TÊTE */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <MessageSquare size={24} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Campagnes WhatsApp &amp; Codes Promo
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Prévenez vos clients en quelques clics lors d&apos;un nouveau drop ou d&apos;une promotion.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="bg-slate-100 hover:bg-slate-200/80 text-slate-700 px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
            Actualiser
          </button>

          <div className="inline-flex bg-slate-100 p-1.5 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab("broadcast")}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 cursor-pointer ${
                activeTab === "broadcast"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Megaphone size={15} /> Campagnes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("promos")}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 cursor-pointer ${
                activeTab === "promos"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Tag size={15} /> Codes Promo ({activePromoList.length})
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB 1 : CAMPAGNES WHATSAPP (OPTION 2 INTELLIGENTE)        */}
      {/* ========================================================= */}
      {activeTab === "broadcast" && (
        <div className="space-y-6">
          {/* ÉTAPE 1 & 2 : CRÉATION DU MESSAGE + APERÇU WHATSAPP */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                  Étape 1 sur 2
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 mt-1.5">
                  Préparez votre message
                </h2>
              </div>

              {/* Modèles rapides */}
              <div className="flex flex-wrap gap-1.5">
                {AD_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPromoTitle(preset.title);
                      setDiscount(preset.discount);
                      setValidUntil(preset.validUntil);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      promoTitle === preset.title
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Formulaire simple */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Titre de l&apos;annonce
                  </label>
                  <input
                    type="text"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ce que vous annoncez (nouveauté, remise...)
                  </label>
                  <input
                    type="text"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Quand / Durée de l&apos;offre
                  </label>
                  <input
                    type="text"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ajouter un code promo actif (optionnel)
                  </label>
                  <select
                    value={selectedPromoIdForAd}
                    onChange={(e) => setSelectedPromoIdForAd(e.target.value)}
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 cursor-pointer focus:outline-none focus:bg-white focus:border-indigo-500"
                  >
                    <option value="">Aucun code promo</option>
                    {activePromoList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} (-{p.discount_value}
                        {p.discount_type === "percent" ? "%" : " TND"})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1 text-xs font-semibold text-slate-700">
                  {brandSlug && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeStoreLink}
                        onChange={(e) => setIncludeStoreLink(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Inclure le lien de ma boutique
                    </label>
                  )}

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={personalizeGreeting}
                      onChange={(e) => setPersonalizeGreeting(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    Dire « Bonjour [Prénom] »
                  </label>
                </div>
              </div>

              {/* Aperçu réaliste bulle WhatsApp */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-emerald-600" /> Aperçu tel que votre client le verra
                </span>

                <div className="bg-[#efeae2] rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-inner">
                  <div className="bg-[#d9fdd3] text-slate-900 rounded-2xl rounded-tr-sm p-4 shadow-xs text-sm leading-relaxed whitespace-pre-wrap max-w-md ml-auto border border-emerald-200/60">
                    {previewMessage}
                    <div className="text-[10px] text-slate-500 text-right mt-1.5 flex items-center justify-end gap-1">
                      <span>Maintenant</span>
                      <span className="text-sky-600 font-bold">✓✓</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyBroadcast}
                  className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {promoCopied ? (
                    <>
                      <CheckCircle2 size={15} className="text-emerald-600" /> Copié dans le presse-papier !
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Copier le texte sans prénom (pour diffusion groupée)
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* ÉTAPE 2 : CHOIX DES CLIENTS & ENVOI */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
                  Étape 2 sur 2
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 mt-1.5 flex items-center gap-2">
                  Choisissez vos clients et envoyez
                </h2>
                <p className="text-xs text-slate-500">
                  {allContacts.length} client{allContacts.length > 1 ? "s" : ""} récupéré{allContacts.length > 1 ? "s" : ""} automatiquement depuis vos commandes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddContact((v) => !v)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <UserPlus size={15} /> Ajouter un client
                </button>

                {/* Choix du mode d'envoi */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSendMode("queue")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      sendMode === "queue"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Envoi 1 par 1 (Prénom)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode("broadcast")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      sendMode === "broadcast"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Envoi groupé (Diffusion)
                  </button>
                </div>
              </div>
            </div>

            {/* Formulaire ajout rapide d'un contact VIP */}
            {showAddContact && (
              <form
                onSubmit={handleAddManualContact}
                className="bg-indigo-50/60 border border-indigo-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
              >
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Prénom / Nom
                  </label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Ex: Amira"
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-sm text-slate-900"
                    required
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Numéro WhatsApp (Tunisie +216 par défaut)
                  </label>
                  <input
                    type="tel"
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    placeholder="Ex: 22 123 456"
                    className="w-full bg-white border border-slate-200 px-3 py-2 rounded-xl text-sm text-slate-900"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddContact(false)}
                    className="bg-white border border-slate-200 text-slate-600 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </form>
            )}

            {/* Filtres d'audience */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setAudienceSegment("all")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    audienceSegment === "all"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Users size={14} /> Tous ({allContacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAudienceSegment("vip")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    audienceSegment === "vip"
                      ? "bg-amber-500 text-white"
                      : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                  }`}
                >
                  <Crown size={14} /> Fidèles &amp; VIP ({vipContacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAudienceSegment("recent")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    audienceSegment === "recent"
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                  }`}
                >
                  <Clock size={14} /> 30 derniers jours ({recentContacts.length})
                </button>
              </div>

              <input
                type="text"
                value={audienceSearch}
                onChange={(e) => setAudienceSearch(e.target.value)}
                placeholder="Chercher un client..."
                className="w-full sm:w-56 bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl text-xs text-slate-900 focus:outline-none focus:bg-white"
              />
            </div>

            {filteredAudience.length === 0 ? (
              <div className="bg-slate-50 rounded-2xl p-10 text-center space-y-2">
                <Users size={30} className="mx-auto text-slate-300" />
                <p className="text-sm font-bold text-slate-600">
                  Aucun client dans cette liste pour le moment
                </p>
                <p className="text-xs text-slate-400">
                  Dès qu&apos;un client passe commande (en ligne ou en caisse avec son numéro), il apparaîtra ici automatiquement.
                </p>
              </div>
            ) : sendMode === "broadcast" ? (
              /* MODE A : DIFFUSION GROUPÉE GRATUITE VIA WHATSAPP BUSINESS (.vcf) */
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-5 space-y-4">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-emerald-950">
                    Envoyer à {filteredAudience.length} client{filteredAudience.length > 1 ? "s" : ""} d&apos;un seul coup (100 % gratuit)
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Utilisez la fonction « Liste de diffusion » officielle de WhatsApp Business sur votre téléphone :
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="bg-white rounded-xl p-3.5 border border-emerald-200/60 space-y-1">
                    <span className="font-black text-emerald-700">1. Télécharger les numéros</span>
                    <p className="text-slate-600">
                      Cliquez ci-dessous et ouvrez le fichier sur votre téléphone : tous vos clients seront enregistrés sous « {brandName} - ... ».
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3.5 border border-emerald-200/60 space-y-1">
                    <span className="font-black text-emerald-700">2. Créer la diffusion</span>
                    <p className="text-slate-600">
                      Dans WhatsApp Business → <strong>Nouvelle diffusion</strong> → tapez « {brandName} » et cochez vos clients (jusqu&apos;à 256).
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-3.5 border border-emerald-200/60 space-y-1">
                    <span className="font-black text-emerald-700">3. Coller &amp; Envoyer</span>
                    <p className="text-slate-600">
                      Collez votre annonce (et ajoutez votre photo/vidéo du drop) puis envoyez en 1 clic !
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadVcf}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer transition"
                  >
                    <Download size={16} /> Télécharger les {filteredAudience.length} contacts (.vcf)
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBroadcast}
                    className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 px-5 py-3 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition"
                  >
                    <Copy size={15} /> Copier le message
                  </button>
                </div>
              </div>
            ) : (
              /* MODE B : FILE D'ENVOI INTELLIGENTE 1 PAR 1 */
              <div className="space-y-4">
                {/* Barre de progression & Bouton Suivant */}
                <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-slate-300 font-medium">
                        Progression de cette campagne
                      </span>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-xl font-black">
                          {sentInCurrentSegment} / {filteredAudience.length}
                        </span>
                        <span className="text-xs text-emerald-400 font-semibold">
                          envoyé{sentInCurrentSegment > 1 ? "s" : ""}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sentContactIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleResetQueue}
                          className="bg-white/10 hover:bg-white/20 text-white px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <RotateCcw size={13} /> Réinitialiser
                        </button>
                      )}

                      {nextPendingContact ? (
                        <button
                          type="button"
                          onClick={() => handleSendToContact(nextPendingContact)}
                          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-md cursor-pointer transition"
                        >
                          <Send size={15} /> Envoyer à {nextPendingContact.name}
                          <ChevronRight size={16} />
                        </button>
                      ) : (
                        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5">
                          <CheckCircle2 size={15} /> Tous les clients ont été contactés !
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barre visuelle */}
                  <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (sentInCurrentSegment / filteredAudience.length) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Liste des clients */}
                <div className="border border-slate-200/80 rounded-2xl divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {filteredAudience.map((contact) => {
                    const isSent = sentSet.has(contact.id);
                    return (
                      <div
                        key={contact.id}
                        className={`p-3.5 flex items-center justify-between gap-3 transition ${
                          isSent ? "bg-emerald-50/40" : "bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleSentManual(contact.id)}
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition ${
                              isSent
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "border-slate-300 bg-white hover:border-slate-400"
                            }`}
                            title={
                              isSent ? "Marquer comme non envoyé" : "Marquer comme envoyé"
                            }
                          >
                            {isSent && <Check size={14} />}
                          </button>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-sm font-bold truncate ${
                                  isSent ? "text-slate-500 line-through" : "text-slate-900"
                                }`}
                              >
                                {contact.name}
                              </span>
                              {(contact.orderCount >= 2 || contact.totalSpent >= 150) && (
                                <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  VIP
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {contact.phone}
                              {contact.orderCount > 0 &&
                                ` • ${contact.orderCount} commande${
                                  contact.orderCount > 1 ? "s" : ""
                                } (${contact.totalSpent.toFixed(0)} TND)`}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSendToContact(contact)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                            isSent
                              ? "bg-slate-100 hover:bg-slate-200 text-slate-600"
                              : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs"
                          }`}
                        >
                          <Send size={13} /> {isSent ? "Renvoyer" : "Envoyer"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2 : CODES PROMO                                       */}
      {/* ========================================================= */}
      {activeTab === "promos" && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Tag className="text-emerald-600" size={20} /> Gestion des Codes Promo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Vos clients peuvent saisir ces codes dans leur panier en ligne pour obtenir une réduction immédiate.
            </p>
          </div>

          <form
            onSubmit={handleCreatePromo}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/85 items-end"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600">
                  Code Promo *
                </label>
                <button
                  type="button"
                  onClick={handleGenerateRandomCode}
                  className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Wand2 size={11} /> Générer
                </button>
              </div>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="ex: SUMMER20"
                className="w-full uppercase bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm font-bold text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Réduction *
              </label>
              <div className="flex gap-1.5">
                <select
                  value={newDiscountType}
                  onChange={(e) =>
                    setNewDiscountType(e.target.value as "percent" | "fixed")
                  }
                  className="bg-white border border-slate-200 px-2.5 py-2.5 rounded-xl text-xs font-bold text-slate-900"
                >
                  <option value="percent">%</option>
                  <option value="fixed">TND</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={newDiscountValue}
                  onChange={(e) => setNewDiscountValue(e.target.value)}
                  placeholder="20"
                  className="w-full bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Min. achat (TND)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newMinPurchase}
                onChange={(e) => setNewMinPurchase(e.target.value)}
                placeholder="Optionnel"
                className="w-full bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Date de fin
              </label>
              <input
                type="date"
                value={newExpiresAt}
                onChange={(e) => setNewExpiresAt(e.target.value)}
                className="w-full bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm text-slate-900"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={creatingPromo}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-sm font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus size={16} /> {creatingPromo ? "Création..." : "Créer"}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Codes enregistrés ({displayedPromoList.length})
              </h4>

              <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPromoFilter("all")}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    promoFilter === "all"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Tous ({promoList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPromoFilter("active")}
                  className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                    promoFilter === "active"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Actifs ({activePromoList.length})
                </button>
              </div>
            </div>

            {displayedPromoList.length === 0 ? (
              <p className="text-sm text-slate-400 py-10 text-center bg-slate-50 rounded-2xl">
                Aucun code promo pour le moment.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {displayedPromoList.map((promo) => {
                  const isExpired = Boolean(
                    promo.expires_at && new Date(promo.expires_at) < new Date()
                  );
                  const isUsable = promo.is_active && !isExpired;
                  return (
                    <div
                      key={promo.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition ${
                        isUsable
                          ? "bg-white border-slate-200 shadow-2xs"
                          : "bg-slate-100 border-slate-200 opacity-65"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-slate-900 font-mono tracking-wider">
                              {promo.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyPromoCode(promo.code)}
                              className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                              title="Copier le code"
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                          <p className="text-sm font-extrabold text-indigo-600">
                            -{promo.discount_value}
                            {promo.discount_type === "percent" ? "%" : " TND"}
                          </p>
                          <div className="text-xs text-slate-500 space-y-0.5">
                            {Number(promo.min_purchase) > 0 && (
                              <span className="block">
                                Min. d&apos;achat : {promo.min_purchase} TND
                              </span>
                            )}
                            {promo.expires_at && (
                              <span className="block">
                                Expire le{" "}
                                {new Date(promo.expires_at).toLocaleDateString(
                                  "fr-FR"
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            isExpired
                              ? "bg-rose-100 text-rose-800"
                              : promo.is_active
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {isExpired
                            ? "Expiré"
                            : promo.is_active
                            ? "Actif"
                            : "Inactif"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        {isUsable ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPromoIdForAd(promo.id);
                              setActiveTab("broadcast");
                            }}
                            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                          >
                            <Megaphone size={13} /> Utiliser dans une pub
                          </button>
                        ) : (
                          <span />
                        )}

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePromo(promo)}
                            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          >
                            {promo.is_active ? "Désactiver" : "Activer"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPromoToDelete(promo)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALE CONFIRMATION SUPPRESSION CODE PROMO */}
      {promoToDelete && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Supprimer le code {promoToDelete.code} ?
              </h3>
              <button
                type="button"
                onClick={() => setPromoToDelete(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-slate-600">
              Vos clients ne pourront plus utiliser ce code promo dans leur panier.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPromoToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmDeletePromo}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}