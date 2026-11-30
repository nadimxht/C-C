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

const AD_PRESETS = [
  {
    label: "Nouvelle Collection",
    title: "✨ Nouvelle Collection Disponible !",
    discount: "Découvrez nos nouvelles pièces en édition limitée",
    validUntil: "dès maintenant en boutique",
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
];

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
  const [promoCopied, setPromoCopied] = useState(false);

  // Promo Codes
  const [promoList, setPromoList] = useState<PromoCode[]>([]);
  const [promoFilter, setPromoFilter] = useState<"all" | "active">("all");
  const [newCode, setNewCode] = useState("");
  const [newDiscountType, setNewDiscountType] = useState<"percent" | "fixed">("percent");
  const [newDiscountValue, setNewDiscountValue] = useState("");
  const [newMinPurchase, setNewMinPurchase] = useState("");
  const [newExpiresAt, setNewExpiresAt] = useState("");
  const [creatingPromo, setCreatingPromo] = useState(false);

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

    await fetchPromoCodes(bId);
    setLoading(false);
    setRefreshing(false);
    if (isManualRefresh) {
      toast.success("Données marketing actualisées.");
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
        expires_at: newExpiresAt ? new Date(`${newExpiresAt}T23:59:59`).toISOString() : null,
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

  async function handleDeletePromo(id: string) {
    if (!businessId || !confirm("Voulez-vous vraiment supprimer ce code promo ?")) return;
    const { error } = await supabase
      .from("promo_codes")
      .delete()
      .eq("id", id)
      .eq("business_id", businessId);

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

  const broadcastMessage = `✨ *${brandName}* ✨\n\n${promoTitle}\n\n${discount} (${validUntil}).${
    linkedPromo
      ? `\n\n🎁 Code promo : *${linkedPromo.code}* (-${linkedPromo.discount_value}${
          linkedPromo.discount_type === "percent" ? "%" : " TND"
        })`
      : ""
  }${includeStoreLink && storeUrl ? `\n\n🛍️ Commandez en ligne :\n${storeUrl}` : ""}\n\nÀ très vite ! 🖤`;

  function handleCopyBroadcast() {
    navigator.clipboard.writeText(broadcastMessage);
    setPromoCopied(true);
    toast.success("Annonce copiée !");
    setTimeout(() => setPromoCopied(false), 3000);
  }

  function handleShareBroadcastOnWhatsApp() {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(broadcastMessage)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-7 w-64 bg-slate-200 rounded-xl" />
            <div className="h-3.5 w-80 bg-slate-200/70 rounded-lg" />
          </div>
          <div className="h-10 w-64 bg-slate-200 rounded-2xl" />
        </div>
        <div className="bg-white rounded-3xl border border-slate-100 h-96" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 font-sans">
      {/* Header + Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <MessageSquare className="text-emerald-600" size={24} /> Publicité WhatsApp &amp; Codes Promo
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            Créez des codes promo utilisables en boutique et partagez vos annonces sur WhatsApp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 p-2.5 rounded-2xl text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
            title="Actualiser"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
          </button>

          <div className="flex bg-slate-200/70 p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setActiveTab("broadcast")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "broadcast"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Megaphone size={14} /> Annonces WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("promos")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "promos"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Tag size={14} /> Codes Promo ({activePromoList.length})
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1 : ANNONCES WHATSAPP */}
      {activeTab === "broadcast" && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-2xs p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Megaphone className="text-emerald-600" size={20} /> Générateur d&apos;Annonces WhatsApp
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Générez une pub avec votre code promo et le lien de votre boutique, puis partagez-la en 1 clic.
              </p>
            </div>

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
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[10px] font-bold transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Titre de l&apos;annonce
                </label>
                <input
                  type="text"
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  className="w-full border border-slate-200 bg-slate-50 p-3 rounded-xl text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Détail de l&apos;offre / Collection
                </label>
                <input
                  type="text"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full border border-slate-200 bg-slate-50 p-3 rounded-xl text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Validité / Période
                </label>
                <input
                  type="text"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full border border-slate-200 bg-slate-50 p-3 rounded-xl text-xs font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Inclure un code promo actif
                </label>
                <select
                  value={selectedPromoIdForAd}
                  onChange={(e) => setSelectedPromoIdForAd(e.target.value)}
                  className="w-full border border-slate-200 bg-slate-50 p-3 rounded-xl text-xs font-medium text-slate-900 cursor-pointer"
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

              {brandSlug && (
                <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeStoreLink}
                      onChange={(e) => setIncludeStoreLink(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    Inclure le lien de la boutique
                  </label>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Sparkles size={12} /> Aperçu prêt à partager
              </span>
              <div className="bg-slate-900 text-emerald-300 p-4 rounded-2xl text-xs font-mono leading-relaxed whitespace-pre-wrap shadow-inner min-h-[200px]">
                {broadcastMessage}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyBroadcast}
                  className="bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {promoCopied ? (
                    <>
                      <CheckCircle2 size={15} /> Copié !
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Copier le texte
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleShareBroadcastOnWhatsApp}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <Send size={15} /> Partager sur WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2 : CODES PROMO */}
      {activeTab === "promos" && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-2xs p-6 space-y-6">
          <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Tag className="text-emerald-600" size={20} /> Gestion des Codes Promo
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Les clients peuvent appliquer ces codes directement dans leur panier lors de la commande.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCreatePromo}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/85 items-end"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold text-slate-600 uppercase">
                  Code Promo *
                </label>
                <button
                  type="button"
                  onClick={handleGenerateRandomCode}
                  className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Wand2 size={10} /> Générer
                </button>
              </div>
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="ex: SUMMER20"
                className="w-full uppercase bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-bold text-slate-900"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Réduction *
              </label>
              <div className="flex gap-1">
                <select
                  value={newDiscountType}
                  onChange={(e) => setNewDiscountType(e.target.value as "percent" | "fixed")}
                  className="bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-medium text-slate-900"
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
                  placeholder="Valeur"
                  className="w-full bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-medium text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Min. Achat (TND)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newMinPurchase}
                onChange={(e) => setNewMinPurchase(e.target.value)}
                placeholder="0 (optionnel)"
                className="w-full bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-medium text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                Expiration
              </label>
              <input
                type="date"
                value={newExpiresAt}
                onChange={(e) => setNewExpiresAt(e.target.value)}
                className="w-full bg-white border border-slate-200 p-2.5 rounded-xl text-xs font-medium text-slate-900"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={creatingPromo}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus size={14} /> {creatingPromo ? "Création..." : "Créer"}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Codes enregistrés ({displayedPromoList.length})
              </h4>

              <div className="flex bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPromoFilter("all")}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    promoFilter === "all" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                  }`}
                >
                  Tous ({promoList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPromoFilter("active")}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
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
              <p className="text-xs text-slate-400 italic py-8 text-center bg-slate-50 rounded-2xl">
                Aucun code promo dans cette vue.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {displayedPromoList.map((promo) => {
                  const isExpired = promo.expires_at && new Date(promo.expires_at) < new Date();
                  return (
                    <div
                      key={promo.id}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-2 transition ${
                        promo.is_active && !isExpired
                          ? "bg-white border-slate-200 shadow-2xs"
                          : "bg-slate-100 border-slate-200 opacity-65"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-xs text-slate-900 font-mono tracking-wider">
                            {promo.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyPromoCode(promo.code)}
                            className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                            title="Copier le code"
                          >
                            <Copy size={12} />
                          </button>
                          <span
                            className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                              isExpired
                                ? "bg-rose-100 text-rose-800"
                                : promo.is_active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {isExpired ? "Expiré" : promo.is_active ? "Actif" : "Inactif"}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-indigo-600">
                          -{promo.discount_value}
                          {promo.discount_type === "percent" ? "%" : " TND"}
                        </p>
                        <div className="text-[10px] text-slate-400 space-y-0.5">
                          {Number(promo.min_purchase) > 0 && (
                            <span className="block">Min : {promo.min_purchase} TND</span>
                          )}
                          {promo.expires_at && (
                            <span className="block">
                              Expire : {new Date(promo.expires_at).toLocaleDateString("fr-FR")}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePromo(promo)}
                          className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                        >
                          {promo.is_active ? "Désactiver" : "Activer"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(promo.id)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}