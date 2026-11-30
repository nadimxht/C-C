"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import {
  DollarSign,
  Users,
  AlertTriangle,
  Clock,
  TrendingUp,
  ShoppingBag,
  CheckCircle2,
  MessageSquare,
  X,
  ChevronRight,
  ChevronLeft,
  Store,
  Copy,
  ExternalLink,
  Search,
  RefreshCw,
  ArrowUpRight,
  Ticket,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface SaleItem {
  product_id?: string;
  product_name: string;
  quantity: number;
  unit_price: number;
}

interface Sale {
  id: string;
  created_at: string;
  invoice_number: string;
  pickup_code: string;
  client_name: string;
  client_phone: string;
  total_amount: number;
  payment_method: string;
  status: string;
  items: SaleItem[];
}

interface StoreProduct {
  id: string;
  name: string;
  stock: number;
  category?: string;
}

interface ClientSummary {
  name: string;
  phone: string;
  totalOrders: number;
  totalSpent: number;
  lastOrderDate: string;
  history: Sale[];
}

export default function AdminDashboardPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [brandSlug, setBrandSlug] = useState<string | null>(null);

  const [todaySales, setTodaySales] = useState<Sale[]>([]);
  const [todayFilter, setTodayFilter] = useState<"all" | "pending" | "paid">("all");
  const [allSales, setAllSales] = useState<Sale[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<StoreProduct[]>([]);

  const [totalRevenue, setTotalRevenue] = useState(0);
  const [monthlyRevenue, setMonthlyRevenue] = useState(0);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [clientsList, setClientsList] = useState<ClientSummary[]>([]);

  const [isClientsModalOpen, setIsClientsModalOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [selectedClient, setSelectedClient] = useState<ClientSummary | null>(null);

  useEffect(() => {
    fetchDashboardData(false);
  }, []);

  async function fetchDashboardData(isManualRefresh = false) {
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
      .select("business_id")
      .eq("id", user.id)
      .single();

    if (!profile?.business_id) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const bizId = profile.business_id;
    const todayStr = new Date().toLocaleDateString("en-CA");
    const currentMonth = todayStr.slice(0, 7);

    const [settingsRes, salesRes, storeProductsRes] = await Promise.all([
      supabase
        .from("business_settings")
        .select("slug")
        .eq("business_id", bizId)
        .maybeSingle(),
      supabase
        .from("store_sales")
        .select("*")
        .eq("business_id", bizId)
        .order("created_at", { ascending: false }),
      supabase
        .from("store_products")
        .select("id, name, stock, category")
        .eq("business_id", bizId),
    ]);

    if (settingsRes.data?.slug) {
      setBrandSlug(settingsRes.data.slug);
    }

    const sales: Sale[] = salesRes.data || [];
    const storeProducts: StoreProduct[] = storeProductsRes.data || [];

    setAllSales(sales);

    const todayNonCanceled = sales.filter((s) => {
      if (!s.created_at || s.status === "canceled") return false;
      return new Date(s.created_at).toLocaleDateString("en-CA") === todayStr;
    });
    setTodaySales(todayNonCanceled);

    const paidSales = sales.filter((s) => s.status === "paid");

    setTotalRevenue(
      paidSales.reduce((acc, s) => acc + (Number(s.total_amount) || 0), 0)
    );

    setMonthlyRevenue(
      paidSales
        .filter((s) => new Date(s.created_at).toLocaleDateString("en-CA").startsWith(currentMonth))
        .reduce((acc, s) => acc + (Number(s.total_amount) || 0), 0)
    );

    setTodayRevenue(
      todayNonCanceled
        .filter((s) => s.status === "paid")
        .reduce((acc, s) => acc + (Number(s.total_amount) || 0), 0)
    );

    // Aggregate loyal customers from store_sales
    const clientMap = new Map<string, ClientSummary>();
    sales
      .filter((s) => s.status !== "canceled")
      .forEach((s) => {
        const phoneVal = (s.client_phone || "").trim();
        const key = (phoneVal && phoneVal !== "Sur place" ? phoneVal : s.client_name || "").trim();
        if (!key) return;

        const existing = clientMap.get(key) || {
          name: s.client_name || "Client",
          phone: phoneVal || "Non renseigné",
          totalOrders: 0,
          totalSpent: 0,
          lastOrderDate: s.created_at,
          history: [],
        };

        existing.totalOrders += 1;
        if (s.status === "paid") {
          existing.totalSpent += Number(s.total_amount) || 0;
        }
        existing.history.push(s);
        clientMap.set(key, existing);
      });

    setClientsList(
      Array.from(clientMap.values()).sort((a, b) => b.totalSpent - a.totalSpent)
    );

    setLowStockProducts(
      storeProducts.filter((prod) => Number(prod.stock) <= 3)
    );

    setLoading(false);
    setRefreshing(false);
    if (isManualRefresh) {
      toast.success("Tableau de bord actualisé.");
    }
  }

  const monthlyChartData = useMemo(() => {
    const monthlyMap: Record<string, number> = {};
    const monthsNames = [
      "Jan", "Fév", "Mar", "Avr", "Mai", "Juin",
      "Juil", "Août", "Sep", "Oct", "Nov", "Déc",
    ];

    const currentYear = new Date().getFullYear();
    monthsNames.forEach((_, idx) => {
      const key = `${currentYear}-${String(idx + 1).padStart(2, "0")}`;
      monthlyMap[key] = 0;
    });

    allSales.forEach((sale) => {
      if (sale.status === "paid" && sale.created_at) {
        const d = new Date(sale.created_at);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (monthlyMap[key] !== undefined) {
          monthlyMap[key] += Number(sale.total_amount) || 0;
        }
      }
    });

    return Object.keys(monthlyMap).map((key) => {
      const [, monthIdx] = key.split("-");
      return {
        month: monthsNames[parseInt(monthIdx, 10) - 1],
        revenue: Number(monthlyMap[key].toFixed(2)),
      };
    });
  }, [allSales]);

  const topProductsThisMonth = useMemo(() => {
    const currentMonth = new Date().toLocaleDateString("en-CA").slice(0, 7);
    const productStats = new Map<string, { name: string; qty: number; revenue: number }>();

    allSales
      .filter(
        (s) =>
          s.status === "paid" &&
          s.created_at &&
          new Date(s.created_at).toLocaleDateString("en-CA").startsWith(currentMonth)
      )
      .forEach((s) => {
        if (!Array.isArray(s.items)) return;
        s.items.forEach((item) => {
          const key = item.product_id || item.product_name;
          const prev = productStats.get(key) || {
            name: item.product_name,
            qty: 0,
            revenue: 0,
          };
          const qty = Number(item.quantity) || 0;
          prev.qty += qty;
          prev.revenue += qty * (Number(item.unit_price) || 0);
          productStats.set(key, prev);
        });
      });

    return Array.from(productStats.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [allSales]);

  const pendingOrdersCount = useMemo(
    () => allSales.filter((s) => s.status === "pending").length,
    [allSales]
  );

  const todayPendingCount = todaySales.filter((s) => s.status === "pending").length;
  const todayPaidCount = todaySales.filter((s) => s.status === "paid").length;

  const filteredTodaySales = todaySales.filter((s) => {
    if (todayFilter === "pending") return s.status === "pending";
    if (todayFilter === "paid") return s.status === "paid";
    return true;
  });

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clientsList;
    return clientsList.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [clientsList, clientSearch]);

  function handleCopyStoreLink() {
    if (!brandSlug || typeof window === "undefined") return;
    navigator.clipboard.writeText(`${window.location.origin}/store/${brandSlug}`);
    toast.success("Lien de la boutique copié !");
  }

  if (loading) {
    return (
      <div className="space-y-8 max-w-6xl mx-auto pb-12 animate-pulse">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-slate-200 rounded-xl" />
            <div className="h-3.5 w-72 bg-slate-200/70 rounded-lg" />
          </div>
          <div className="h-10 w-48 bg-slate-200 rounded-2xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white p-5 rounded-3xl border border-slate-100 h-32" />
          ))}
        </div>
        <div className="bg-white rounded-3xl p-6 border border-slate-100 h-80" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-12">
      {/* Header & Quick Links */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Tableau de Bord</h1>
          <p className="text-xs text-slate-500 font-medium">
            Vue d&apos;ensemble en temps réel des ventes et commandes de votre boutique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
            title="Actualiser les données"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>

          {brandSlug && (
            <>
              <button
                type="button"
                onClick={handleCopyStoreLink}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <Store size={14} /> Copier Lien Store <Copy size={12} className="opacity-75" />
              </button>
              <a
                href={`/store/${brandSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl text-slate-600 transition"
                title="Ouvrir la boutique publique"
              >
                <ExternalLink size={15} />
              </a>
            </>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/admin/expenses"
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-2xs space-y-3 hover:border-emerald-300 hover:shadow-md transition group block"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider group-hover:text-emerald-600 transition">
              CA Global Encaissé
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <DollarSign size={16} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-2xl font-black text-slate-900 truncate">
                {totalRevenue.toFixed(2)} TND
              </h2>
              <span className="text-[10px] font-bold text-emerald-600 flex items-center shrink-0">
                <TrendingUp size={12} className="mr-0.5" /> Bilan
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Ce mois : <strong className="text-slate-700">{monthlyRevenue.toFixed(0)}</strong> • Auj. :{" "}
              <strong className="text-emerald-600">+{todayRevenue.toFixed(0)} TND</strong>
            </p>
          </div>
        </Link>

        <Link
          href="/admin/store"
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-2xs space-y-3 hover:border-indigo-300 hover:shadow-md transition group block"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider group-hover:text-indigo-600 transition">
              Commandes En Attente
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
              <ShoppingBag size={16} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-black text-slate-900">{pendingOrdersCount}</h2>
              <span className="text-[10px] font-bold text-indigo-600 flex items-center gap-0.5">
                Gérer <ArrowUpRight size={12} />
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Aujourd&apos;hui : <strong className="text-amber-600">{todayPendingCount}</strong> en attente •{" "}
              <strong className="text-emerald-600">{todayPaidCount}</strong> payée(s)
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setIsClientsModalOpen(true)}
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-2xs space-y-3 cursor-pointer hover:border-purple-300 hover:shadow-md transition group text-left w-full"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider group-hover:text-purple-600 transition">
              Clients Boutique
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold group-hover:bg-purple-600 group-hover:text-white transition">
              <Users size={16} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-black text-slate-900">{clientsList.length}</h2>
              <span className="text-[10px] font-bold text-purple-600 flex items-center gap-1">
                Voir la liste <ChevronRight size={12} />
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Historique achats &amp; WhatsApp
            </p>
          </div>
        </button>

        <Link
          href="/admin/store"
          className="bg-white p-5 rounded-3xl border border-slate-100 shadow-2xs space-y-3 hover:border-rose-300 hover:shadow-md transition group block"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider group-hover:text-rose-600 transition">
              Alertes Stock
            </span>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                lowStockProducts.length > 0
                  ? "bg-rose-50 text-rose-600 animate-pulse"
                  : "bg-slate-100 text-slate-400"
              }`}
            >
              <AlertTriangle size={16} />
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <h2
                className={`text-2xl font-black ${
                  lowStockProducts.length > 0 ? "text-rose-600" : "text-slate-900"
                }`}
              >
                {lowStockProducts.length}
              </h2>
              <span className="text-[10px] font-bold text-slate-500 flex items-center gap-0.5">
                Réapprovisionner <ArrowUpRight size={12} />
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Articles avec stock ≤ 3 unités
            </p>
          </div>
        </Link>
      </div>

      {/* Graphique CA Mensuel */}
      <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900">
              Évolution des Ventes Mensuelles ({new Date().getFullYear()})
            </h3>
            <p className="text-xs text-slate-500">
              Chiffre d&apos;affaires encaissé par mois (en TND)
            </p>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Ventes Boutique
          </div>
        </div>

        <div className="h-72 w-full min-w-0 pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyChartData}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                width={56}
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: any) => [`${Number(value || 0).toFixed(2)} TND`, "Ventes"]}
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderRadius: "12px",
                  border: "none",
                  color: "#fff",
                  fontSize: "12px",
                }}
                itemStyle={{ color: "#fff" }}
              />
              <Bar dataKey="revenue" fill="#10b981" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grille principale */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Commandes du Jour */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-100 shadow-2xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Clock size={16} className="text-indigo-600" /> Commandes &amp; Ventes du Jour
              </h3>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                {todaySales.length} commande(s) enregistrée(s) aujourd&apos;hui
              </p>
            </div>

            <Link
              href="/admin/store"
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 self-start sm:self-auto"
            >
              Ouvrir le store <ChevronRight size={14} />
            </Link>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-fit">
            {[
              { id: "all", label: `Toutes (${todaySales.length})` },
              { id: "pending", label: `En attente (${todayPendingCount})` },
              { id: "paid", label: `Payées (${todayPaidCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTodayFilter(tab.id as any)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                  todayFilter === tab.id
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredTodaySales.length === 0 ? (
            <p className="text-xs text-slate-400 italic bg-slate-50 p-6 rounded-2xl text-center">
              Aucune commande dans cette catégorie aujourd&apos;hui.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl p-4 bg-slate-50/50 max-h-96 overflow-y-auto">
              {filteredTodaySales.map((s) => (
                <div
                  key={s.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-md font-mono font-bold flex items-center gap-1">
                        <Ticket size={10} /> {s.pickup_code}
                      </span>
                      <h4 className="font-bold text-xs text-slate-900 truncate">
                        {s.client_name}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {Array.isArray(s.items)
                        ? s.items.map((i) => `${i.quantity}× ${i.product_name}`).join(", ")
                        : "Articles"}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-black text-xs text-slate-900 block">
                      {Number(s.total_amount).toFixed(2)} TND
                    </span>
                    <span
                      className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full inline-block mt-0.5 ${
                        s.status === "paid"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {s.status === "paid" ? "Payé" : "En attente"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Colonne Droite */}
        <div className="space-y-6">
          {/* Alertes Stock */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-2xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <AlertTriangle size={16} className="text-rose-500" /> Articles à Réapprovisionner
              </h3>
              <Link
                href="/admin/store"
                className="text-[11px] font-bold text-indigo-600 hover:underline"
              >
                Gérer →
              </Link>
            </div>

            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-emerald-600 font-medium flex items-center gap-1.5">
                <CheckCircle2 size={14} /> Tous les stocks sont suffisants.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {lowStockProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="bg-amber-50 border border-amber-100 p-3 rounded-2xl flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-amber-900 block truncate">{prod.name}</span>
                      <span className="text-[10px] text-amber-700/80">
                        {prod.category || "Boutique"}
                      </span>
                    </div>
                    <span className="font-extrabold text-amber-700 shrink-0">
                      {prod.stock} restant(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Produits Vendus ce mois */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-2xs p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <TrendingUp size={16} className="text-emerald-600" /> Top Articles (Ce mois)
              </h3>
              <Link
                href="/admin/store"
                className="text-[11px] font-bold text-indigo-600 hover:underline"
              >
                Catalogue →
              </Link>
            </div>

            {topProductsThisMonth.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Aucune vente encaissée ce mois-ci.
              </p>
            ) : (
              <div className="space-y-3">
                {topProductsThisMonth.map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <strong className="text-slate-900 block truncate">{item.name}</strong>
                      <span className="text-[10px] text-slate-400">
                        {item.qty} unité{item.qty > 1 ? "s" : ""} vendue{item.qty > 1 ? "s" : ""}
                      </span>
                    </div>
                    <span className="font-black text-emerald-600 shrink-0">
                      {item.revenue.toFixed(2)} TND
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modale Clients Boutique */}
      {isClientsModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-4xl h-[85vh] md:h-[600px] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-100">
            <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <Users size={20} />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">
                    Répertoire des Clients Boutique
                  </h2>
                  <p className="text-xs text-slate-500">
                    {clientsList.length} client(s) enregistré(s)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsClientsModalOpen(false);
                  setSelectedClient(null);
                  setClientSearch("");
                }}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 flex-1 min-h-0 overflow-hidden">
              <div
                className={`p-5 overflow-y-auto md:border-r border-slate-100 space-y-3 ${
                  selectedClient ? "hidden md:block" : "block"
                }`}
              >
                <div className="relative sticky top-0 bg-white pb-2 z-10">
                  <Search size={14} className="absolute left-3.5 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Rechercher par nom ou téléphone..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-purple-500"
                  />
                </div>

                {filteredClients.length === 0 ? (
                  <p className="text-xs text-slate-400 italic text-center py-10">
                    Aucun client trouvé.
                  </p>
                ) : (
                  filteredClients.map((client, idx) => {
                    const isSelected =
                      selectedClient?.phone === client.phone &&
                      selectedClient?.name === client.name;
                    return (
                      <div
                        key={idx}
                        onClick={() => setSelectedClient(client)}
                        className={`p-4 rounded-2xl border transition cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? "border-purple-600 bg-purple-50/50 shadow-xs"
                            : "border-slate-100 bg-slate-50/50 hover:bg-slate-100"
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <h4 className="font-bold text-xs text-slate-900 truncate">
                            {client.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                            <span>📞 {client.phone}</span>
                            <span>•</span>
                            <span className="font-bold text-slate-700">
                              {client.totalOrders} commande(s)
                            </span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-black text-xs text-purple-600 block">
                            {client.totalSpent.toFixed(2)} TND
                          </span>
                          <span className="text-[10px] text-slate-400">Total payé</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div
                className={`p-5 overflow-y-auto bg-slate-50/50 flex-col justify-between ${
                  selectedClient ? "flex" : "hidden md:flex"
                }`}
              >
                {selectedClient ? (
                  <div className="space-y-5">
                    <button
                      type="button"
                      onClick={() => setSelectedClient(null)}
                      className="md:hidden inline-flex items-center gap-1 text-xs font-bold text-purple-600 hover:text-purple-800 cursor-pointer"
                    >
                      <ChevronLeft size={15} /> Retour à la liste
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 pb-4">
                      <div>
                        <h3 className="font-black text-sm text-slate-900">
                          {selectedClient.name}
                        </h3>
                        <p className="text-xs text-slate-500">Tél : {selectedClient.phone}</p>
                      </div>

                      {selectedClient.phone.replace(/[^0-9]/g, "") && (
                        <a
                          href={`https://wa.me/${selectedClient.phone.replace(
                            /[^0-9]/g,
                            ""
                          )}?text=${encodeURIComponent(
                            `Bonjour ${selectedClient.name}, merci pour vos achats ! Découvrez nos nouveautés en boutique.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition shadow-sm flex items-center gap-2 cursor-pointer"
                        >
                          <MessageSquare size={14} /> WhatsApp
                        </a>
                      )}
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                        Historique des Commandes ({selectedClient.history.length})
                      </h4>
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {selectedClient.history.map((h) => (
                          <div
                            key={h.id}
                            className="bg-white p-3 rounded-xl border border-slate-200/60 text-xs flex items-center justify-between shadow-2xs gap-2"
                          >
                            <div className="min-w-0">
                              <strong className="text-slate-900 block truncate font-mono">
                                {h.pickup_code} • {h.invoice_number}
                              </strong>
                              <span className="text-[10px] text-slate-500 block truncate">
                                {Array.isArray(h.items)
                                  ? h.items.map((it) => `${it.quantity}× ${it.product_name}`).join(", ")
                                  : "Articles"}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(h.created_at).toLocaleDateString("fr-FR")}
                              </span>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="font-bold text-slate-900 block">
                                {Number(h.total_amount).toFixed(2)} TND
                              </span>
                              <span
                                className={`text-[9px] uppercase font-black px-2 py-0.5 rounded-full ${
                                  h.status === "paid"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {h.status === "paid" ? "Payé" : "En attente"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="my-auto text-center text-slate-400 text-xs space-y-2 py-20">
                    <Users size={32} className="mx-auto text-slate-300" />
                    <p>
                      Sélectionnez un client à gauche pour voir ses commandes et lui écrire sur WhatsApp.
                    </p>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-200/60 flex justify-end mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsClientsModalOpen(false);
                      setSelectedClient(null);
                      setClientSearch("");
                    }}
                    className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}