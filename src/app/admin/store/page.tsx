"use client";

import { useEffect, useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import { safeHttpUrl } from "@/lib/safe-url";
import { PhoneNumberField } from "@/app/components/phone-number-field";
import { toast } from "sonner";
import {
  ShoppingBag,
  Plus,
  Film,
  Minus,
  Trash2,
  Edit,
  Package,
  Receipt,
  X,
  FileText,
  Search,
  Ticket,
  CheckCircle2,
  Printer,
  AlertTriangle,
  RefreshCw,
  MessageSquare,
  Link2,
  Copy,
  ExternalLink,
  CreditCard,
  Banknote,
  Tag,
  Upload,
  Camera,
  Loader2,
  Star,
  Images,
  Store,
  Check,
  LayoutGrid,
  List,
  Clock,
  TrendingUp,
} from "lucide-react";

interface StoreProduct {
  id: string;
  business_id: string;
  name: string;
  description: string;
  price: number;
  cost_price?: number;
  stock: number;
  category: string;
  collection?: string | null;
  image_url: string;
  images?: string[];
   instagram_reel_url?: string | null;
}

interface SaleItem {
  product_id?: string;
  product_name: string;
  quantity: number;
  unit_price: number;
}

interface Sale {
  id: string;
  business_id: string;
  created_at: string;
  invoice_number: string;
  pickup_code: string;
  client_name: string;
  client_phone: string;
  total_amount: number;
  discount_amount?: number;
  promo_code?: string | null;
  payment_method: string;
  status: string;
  items: SaleItem[];
}

interface BrandInfo {
  name: string;
  slug: string | null;
  location: string | null;
  whatsapp_number: string | null;
}

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  tone: "emerald" | "rose";
  onConfirm: () => Promise<void> | void;
}

const PRODUCT_CATEGORY_PRESETS = [
  "Robes",
  "Hauts & T-Shirts",
  "Pantalons & Jeans",
  "Vestes & Manteaux",
  "Ensembles",
  "Jupes",
  "Chemises",
  "Accessoires",
];

const COLLECTION_PRESETS = [
  "Été",
  "Hiver",
  "Printemps",
  "Automne",
  "Nouvelle Collection",
  "Essentiels",
];

function formatRelativeDays(dateInput: string): { text: string; diffDays: number } {
  const created = new Date(dateInput);
  const diffDays = Math.max(
    0,
    Math.floor((Date.now() - created.getTime()) / (1000 * 3600 * 24))
  );
  if (diffDays === 0) return { text: "Aujourd'hui", diffDays };
  if (diffDays === 1) return { text: "Hier", diffDays };
  return { text: `Il y a ${diffDays} jours`, diffDays };
}

function makeShortCode(prefix: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${out}`;
}
function extractInstagramReel(rawUrl: string): {
  shortcode: string;
  cleanUrl: string;
  embedUrl: string;
} | null {
  if (!rawUrl) return null;
  const match = rawUrl
    .trim()
    .match(
      /^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]+)/i
    );
  if (!match) return null;
  const kind = match[1].toLowerCase() === "p" ? "p" : "reel";
  const shortcode = match[2];
  return {
    shortcode,
    cleanUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
    embedUrl: `https://www.instagram.com/${kind}/${shortcode}/embed/`,
  };
}

export default function AdminStorePage() {
  const supabase = createClient();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [brandInfo, setBrandInfo] = useState<BrandInfo>({
    name: "Ma Boutique",
    slug: null,
    location: null,
    whatsapp_number: null,
  });

  const [activeTab, setActiveTab] = useState<"sales" | "products">("products");
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Filters & View
  const [searchQuery, setSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "all" | "pending" | "paid" | "canceled"
  >("all");
  const [productSearch, setProductSearch] = useState("");
  const [selectedProdCategory, setSelectedProdCategory] = useState("Tous");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [productViewMode, setProductViewMode] = useState<"grid" | "list">("grid");

  // Modals & Confirmations
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [selectedSaleForInvoice, setSelectedSaleForInvoice] = useState<Sale | null>(
    null
  );
  const [adjustingStockId, setAdjustingStockId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // POS Modal
  const [isPosModalOpen, setIsPosModalOpen] = useState(false);
  const [posSearch, setPosSearch] = useState("");
  const [posCart, setPosCart] = useState<
    { product: StoreProduct; quantity: number }[]
  >([]);
  const [posClientName, setPosClientName] = useState("");
  const [posClientPhone, setPosClientPhone] = useState("");
  const [posPaymentMethod, setPosPaymentMethod] = useState<"Espèces" | "Carte">(
    "Espèces"
  );
  const [posSubmitting, setPosSubmitting] = useState(false);

  // Product Form
  const [pName, setPName] = useState("");
  const [pDescription, setPDescription] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pCostPrice, setPCostPrice] = useState("");
  const [pStock, setPStock] = useState("");
  const [pCategory, setPCategory] = useState("Robes");
  const [pCollection, setPCollection] = useState("");
  const [pImages, setPImages] = useState<string[]>([]);
  const [pExtraUrl, setPExtraUrl] = useState("");
  const [pReelUrl, setPReelUrl] = useState("");
  const parsedReel = useMemo(() => extractInstagramReel(pReelUrl), [pReelUrl]);
  const hasInvalidReelInput = pReelUrl.trim().length > 0 && !parsedReel;
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    initBusinessAndData();
  }, []);

  async function initBusinessAndData() {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("business_id, businesses(name)")
      .eq("id", user.id)
      .single();

    if (!profile?.business_id) {
      setLoading(false);
      return;
    }

    const bizId = profile.business_id;
    setBusinessId(bizId);

    const { data: settingsData } = await supabase
      .from("business_settings")
      .select("name, slug, location, whatsapp_number")
      .eq("business_id", bizId)
      .maybeSingle();

    setBrandInfo({
      name:
        settingsData?.name ||
        (profile.businesses && (profile.businesses as any).name) ||
        "Ma Boutique",
      slug: settingsData?.slug || null,
      location: settingsData?.location || null,
      whatsapp_number: settingsData?.whatsapp_number || null,
    });

    await fetchData(bizId, false);
  }

  async function fetchData(bizId: string, isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true);

    const [prodRes, salesRes] = await Promise.all([
      supabase
        .from("store_products")
        .select("*")
        .eq("business_id", bizId)
        .order("name"),
      supabase
        .from("store_sales")
        .select("*")
        .eq("business_id", bizId)
        .order("created_at", { ascending: false }),
    ]);

    if (prodRes.data) setProducts(prodRes.data);
    if (salesRes.data) setSales(salesRes.data);

    setLoading(false);
    setRefreshing(false);
    if (isManualRefresh) {
      toast.success("Données actualisées.");
    }
  }

  async function executeConfirm() {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
    } finally {
      setConfirmBusy(false);
      setConfirmDialog(null);
    }
  }

  function requestMarkAsPaid(sale: Sale) {
    if (!businessId) return;

    if (Array.isArray(sale.items)) {
      for (const item of sale.items) {
        if (!item.product_id) continue;
        const prod = products.find((p) => p.id === item.product_id);
        if (prod && prod.stock < item.quantity) {
          toast.error(
            `Stock insuffisant pour "${prod.name}" (${prod.stock} disponible(s), ${item.quantity} demandé(s)).`
          );
          return;
        }
      }
    }

    setConfirmDialog({
      title: "Confirmer l'encaissement",
      message: `Valider le paiement de ${Number(sale.total_amount).toFixed(
        2
      )} TND pour la commande de ${sale.client_name} (${
        sale.pickup_code || sale.invoice_number
      }) ? Le stock sera automatiquement mis à jour.`,
      confirmLabel: "Oui, encaisser",
      tone: "emerald",
      onConfirm: async () => {
        const { error: saleError } = await supabase
          .from("store_sales")
          .update({ status: "paid" })
          .eq("id", sale.id)
          .eq("business_id", businessId);

        if (saleError) {
          toast.error("Erreur lors de la validation : " + saleError.message);
          return;
        }

        toast.success("Commande encaissée et stock mis à jour !");
        fetchData(businessId, false);
      },
    });
  }

  function requestCancelSale(sale: Sale) {
    if (!businessId) return;
    setConfirmDialog({
      title: "Annuler cette commande ?",
      message: `La commande de ${sale.client_name} (${
        sale.pickup_code || sale.invoice_number
      }) sera marquée comme annulée.`,
      confirmLabel: "Annuler la commande",
      tone: "rose",
      onConfirm: async () => {
        const { error } = await supabase
          .from("store_sales")
          .update({ status: "canceled" })
          .eq("id", sale.id)
          .eq("business_id", businessId);

        if (error) {
          toast.error("Erreur : " + error.message);
        } else {
          toast.success("Commande annulée.");
          fetchData(businessId, false);
        }
      },
    });
  }

  function openPosModal() {
    setPosSearch("");
    setPosCart([]);
    setPosClientName("");
    setPosClientPhone("");
    setPosPaymentMethod("Espèces");
    setIsPosModalOpen(true);
  }

  function addToPosCart(product: StoreProduct) {
    if (product.stock <= 0) return;
    setPosCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          toast.error(`Stock maximum atteint (${product.stock}) pour ${product.name}.`);
          return prev;
        }
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updatePosCartQty(productId: string, delta: number) {
    setPosCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.product.stock) {
            toast.error(`Stock maximum atteint (${item.product.stock}).`);
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean) as { product: StoreProduct; quantity: number }[]
    );
  }

  function removeFromPosCart(productId: string) {
    setPosCart((prev) => prev.filter((item) => item.product.id !== productId));
  }

  const posTotal = useMemo(
    () =>
      posCart.reduce(
        (sum, item) => sum + Number(item.product.price) * item.quantity,
        0
      ),
    [posCart]
  );

  async function handleSubmitPosSale(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId || posCart.length === 0) return;
    setPosSubmitting(true);

    const invoiceNumber = makeShortCode("FAC");
    const pickupCode = makeShortCode("POS");
    const itemsPayload: SaleItem[] = posCart.map((c) => ({
      product_id: c.product.id,
      product_name: c.product.name,
      quantity: c.quantity,
      unit_price: Number(c.product.price),
    }));

    try {
      const { data: inserted, error: insertErr } = await supabase
        .from("store_sales")
        .insert([
          {
            business_id: businessId,
            invoice_number: invoiceNumber,
            pickup_code: pickupCode,
            client_name: posClientName.trim() || "Client Comptoir",
            client_phone: posClientPhone.trim() || "Sur place",
            total_amount: Number(posTotal.toFixed(2)),
            payment_method: posPaymentMethod,
            status: "pending",
            items: itemsPayload,
          },
        ])
        .select("*")
        .single();

      if (insertErr || !inserted)
        throw new Error(insertErr?.message || "Insertion échouée");

      const { data: paidRow, error: updateErr } = await supabase
        .from("store_sales")
        .update({ status: "paid" })
        .eq("id", inserted.id)
        .eq("business_id", businessId)
        .select("*")
        .single();

      if (updateErr) throw new Error(updateErr.message);

      toast.success("Vente enregistrée avec succès !");
      setIsPosModalOpen(false);
      await fetchData(businessId, false);
      setSelectedSaleForInvoice((paidRow || { ...inserted, status: "paid" }) as Sale);
    } catch (err: any) {
      toast.error("Erreur vente comptoir : " + err.message);
    } finally {
      setPosSubmitting(false);
    }
  }

  async function handleQuickStockAdjust(prod: StoreProduct, delta: number) {
    if (!businessId || adjustingStockId) return;
    const nextStock = Math.max(0, prod.stock + delta);
    if (nextStock === prod.stock) return;

    setAdjustingStockId(prod.id);
    const { error } = await supabase
      .from("store_products")
      .update({ stock: nextStock })
      .eq("id", prod.id)
      .eq("business_id", businessId);

    setAdjustingStockId(null);
    if (error) {
      toast.error("Erreur mise à jour stock : " + error.message);
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, stock: nextStock } : p))
      );
    }
  }

  async function compressImageForMobile(file: File): Promise<Blob> {
    if (file.size < 450 * 1024) return file;
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => resolve(blob || file), "image/jpeg", 0.85);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  }

  async function handlePhoneImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;

    if (!businessId) {
      toast.error("Entreprise non chargée. Actualisez la page.");
      e.target.value = "";
      return;
    }

    const maxAllowed = 8;
    const remainingSlots = maxAllowed - pImages.length;
    if (remainingSlots <= 0) {
      toast.error(`Maximum ${maxAllowed} photos par article.`);
      e.target.value = "";
      return;
    }

    const validFiles = rawFiles.filter(
      (f) =>
        f.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(f.name) ||
        f.type === ""
    );

    if (validFiles.length === 0) {
      toast.error("Veuillez sélectionner des images valides.");
      e.target.value = "";
      return;
    }

    const filesToProcess = validFiles.slice(0, remainingSlots);
    if (validFiles.length > remainingSlots) {
      toast.info(
        `Seules les ${remainingSlots} premières photos ont été ajoutées (max ${maxAllowed}).`
      );
    }

    setUploadingFile(true);
    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < filesToProcess.length; i++) {
        const file = filesToProcess[i];
        setUploadProgress(`${i + 1}/${filesToProcess.length}`);

        const processedBlob = await compressImageForMobile(file);
        const contentType =
          processedBlob.type && processedBlob.type.startsWith("image/")
            ? processedBlob.type
            : "image/jpeg";
        const ext = contentType.includes("png")
          ? "png"
          : contentType.includes("webp")
          ? "webp"
          : "jpg";
        const filePath = `${businessId}/prod-${Date.now()}-${i}-${Math.random()
          .toString(36)
          .slice(2, 6)}.${ext}`;

        const { error } = await supabase.storage
          .from("product-images")
          .upload(filePath, processedBlob, {
            contentType,
            upsert: false,
          });

        if (error) throw new Error(error.message);

        const { data } = supabase.storage
          .from("product-images")
          .getPublicUrl(filePath);
        uploadedUrls.push(data.publicUrl);
      }

      if (uploadedUrls.length > 0) {
        setPImages((prev) => [...prev, ...uploadedUrls]);
        toast.success(
          `${uploadedUrls.length} photo${uploadedUrls.length > 1 ? "s" : ""} ajoutée${
            uploadedUrls.length > 1 ? "s" : ""
          } !`
        );
      } else {
        toast.error("Aucune photo n'a pu être envoyée.");
      }
    } catch (err: any) {
      toast.error("Erreur d'envoi : " + (err?.message || "Échec de l'envoi"));
    } finally {
      setUploadingFile(false);
      setUploadProgress(null);
      e.target.value = "";
    }
  }

  function handleAddExtraImageUrl() {
    const trimmed = pExtraUrl.trim();
    if (!trimmed) return;
    if (!safeHttpUrl(trimmed)) {
      toast.error("Le lien doit commencer par https:// ou http://");
      return;
    }
    if (pImages.length >= 8) {
      toast.error("Maximum 8 photos par article.");
      return;
    }
    setPImages((prev) => [...prev, trimmed]);
    setPExtraUrl("");
  }

  function handleMakePrimaryImage(idx: number) {
    if (idx === 0) return;
    setPImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
  }

  function handleRemoveImage(idx: number) {
    setPImages((prev) => prev.filter((_, i) => i !== idx));
  }

  const openProductModalForCreate = () => {
    setEditingProductId(null);
    setPName("");
    setPReelUrl("");
    setPDescription("");
    setPPrice("");
    setPCostPrice("");
    setPStock("");
    setPCategory("Robes");
    setPCollection("");
    setPImages([]);
    setPExtraUrl("");
    setIsProductModalOpen(true);
  };

  const openProductModalForEdit = (prod: StoreProduct) => {
    setEditingProductId(prod.id);
    setPName(prod.name);
    setPDescription(prod.description || "");
    setPPrice(prod.price.toString());
    setPCostPrice(prod.cost_price ? prod.cost_price.toString() : "");
    setPStock(prod.stock.toString());
    setPCategory(prod.category || "Nouveautés");
    setPCollection(prod.collection || "");
    setPReelUrl(prod.instagram_reel_url || "");

    const existing =
      Array.isArray(prod.images) && prod.images.length > 0
        ? prod.images.filter(Boolean)
        : prod.image_url
        ? [prod.image_url]
        : [];
    setPImages(existing);
    setPExtraUrl("");
    setIsProductModalOpen(true);
  };

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!businessId) return;

    const cleanImages = pImages
      .map((u) => u.trim())
      .filter((u) => Boolean(safeHttpUrl(u)));

    if (pReelUrl.trim() && !parsedReel) {
  toast.error(
    "Lien Instagram invalide. Collez un lien comme https://www.instagram.com/reel/..."
  );
  return;
}
    setSaving(true);

    const payload = {
      business_id: businessId,
      name: pName.trim(),
      description: pDescription.trim(),
      price: Math.max(0, parseFloat(pPrice) || 0),
      cost_price: Math.max(0, parseFloat(pCostPrice) || 0),
      stock: Math.max(0, parseInt(pStock, 10) || 0),
      category: pCategory.trim() || "Nouveautés",
      collection: pCollection.trim() || null,
      images: cleanImages,
      image_url: cleanImages[0] || null,
      instagram_reel_url: parsedReel ? parsedReel.cleanUrl : null,

    };

    let error;
    if (editingProductId) {
      const res = await supabase
        .from("store_products")
        .update(payload)
        .eq("id", editingProductId)
        .eq("business_id", businessId);
      error = res.error;
    } else {
      const res = await supabase.from("store_products").insert([payload]);
      error = res.error;
    }

    setSaving(false);
    if (error) {
      toast.error("Erreur lors de l'enregistrement : " + error.message);
    } else {
      toast.success(
        editingProductId
          ? "Article mis à jour !"
          : "Nouvel article ajouté à votre boutique !"
      );
      setIsProductModalOpen(false);
      fetchData(businessId, false);
    }
  }

  function requestDeleteProduct(prod: StoreProduct) {
    if (!businessId) return;
    setConfirmDialog({
      title: "Supprimer cet article ?",
      message: `L'article "${prod.name}" sera retiré définitivement de votre boutique en ligne.`,
      confirmLabel: "Supprimer l'article",
      tone: "rose",
      onConfirm: async () => {
        const { error } = await supabase
          .from("store_products")
          .delete()
          .eq("id", prod.id)
          .eq("business_id", businessId);

        if (error) {
          toast.error("Erreur : " + error.message);
        } else {
          toast.success("Article supprimé.");
          fetchData(businessId, false);
        }
      },
    });
  }

  function handleCopyStoreLink() {
    if (!brandInfo.slug || typeof window === "undefined") return;
    navigator.clipboard.writeText(
      `${window.location.origin}/store/${brandInfo.slug}`
    );
    setCopiedLink(true);
    toast.success("Lien de la boutique copié ! Partagez-le sur Instagram ou WhatsApp.");
    setTimeout(() => setCopiedLink(false), 2500);
  }

  const pendingCount = useMemo(
    () => sales.filter((s) => s.status === "pending").length,
    [sales]
  );
  const paidCount = useMemo(
    () => sales.filter((s) => s.status === "paid").length,
    [sales]
  );
  const canceledCount = useMemo(
    () => sales.filter((s) => s.status === "canceled").length,
    [sales]
  );

  const filteredSales = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sales.filter((s) => {
      const matchStatus =
        orderStatusFilter === "all" || s.status === orderStatusFilter;
      const itemsText = Array.isArray(s.items)
        ? s.items
            .map((i) => i.product_name)
            .join(" ")
            .toLowerCase()
        : "";
      const matchSearch =
        !query ||
        (s.client_name?.toLowerCase().includes(query) ?? false) ||
        (s.client_phone?.toLowerCase().includes(query) ?? false) ||
        (s.pickup_code?.toLowerCase().includes(query) ?? false) ||
        (s.invoice_number?.toLowerCase().includes(query) ?? false) ||
        (s.promo_code?.toLowerCase().includes(query) ?? false) ||
        itemsText.includes(query);
      return matchStatus && matchSearch;
    });
  }, [sales, orderStatusFilter, searchQuery]);

  const productCategories = useMemo(() => {
    const cats = Array.from(
      new Set(
        products.map((p) => (p.category || "Nouveautés").trim()).filter(Boolean)
      )
    );
    return ["Tous", ...cats];
  }, [products]);

  const allProductCatSuggestions = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRODUCT_CATEGORY_PRESETS,
          ...products.map((p) => (p.category || "").trim()).filter(Boolean),
        ])
      ),
    [products]
  );

  const allCollectionSuggestions = useMemo(
    () =>
      Array.from(
        new Set([
          ...COLLECTION_PRESETS,
          ...products.map((p) => (p.collection || "").trim()).filter(Boolean),
        ])
      ),
    [products]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock > 0 && p.stock <= 3),
    [products]
  );

  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 0),
    [products]
  );

  const alertStockCount = lowStockProducts.length + outOfStockProducts.length;

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const cat = (p.category || "Nouveautés").trim();
      const col = (p.collection || "").trim();
      const matchCat =
        selectedProdCategory === "Tous" || cat === selectedProdCategory;
      const matchStock =
        stockFilter === "all" ||
        (stockFilter === "low" && p.stock <= 3) ||
        (stockFilter === "out" && p.stock <= 0);
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        cat.toLowerCase().includes(q) ||
        col.toLowerCase().includes(q);
      return matchCat && matchStock && matchSearch;
    });
  }, [products, productSearch, selectedProdCategory, stockFilter]);

  const totalSalesRevenue = useMemo(
    () =>
      sales
        .filter((s) => s.status === "paid")
        .reduce((acc, curr) => acc + (Number(curr.total_amount) || 0), 0),
    [sales]
  );

  const catalogMetrics = useMemo(() => {
    let retailValue = 0;
    let costValue = 0;
    let totalUnits = 0;
    for (const p of products) {
      const qty = Number(p.stock) || 0;
      totalUnits += qty;
      retailValue += (Number(p.price) || 0) * qty;
      costValue += (Number(p.cost_price) || 0) * qty;
    }
    return {
      retailValue,
      costValue,
      potentialMargin: retailValue - costValue,
      totalUnits,
    };
  }, [products]);

  const posFilteredProducts = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    return products.filter(
      (p) => p.stock > 0 && (!q || p.name.toLowerCase().includes(q))
    );
  }, [products, posSearch]);

  const modalPriceVal = parseFloat(pPrice) || 0;
  const modalCostVal = parseFloat(pCostPrice) || 0;
  const modalUnitMargin = modalPriceVal - modalCostVal;
  const modalMarginPct =
    modalPriceVal > 0 ? (modalUnitMargin / modalPriceVal) * 100 : 0;

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-pulse">
        <div className="h-24 bg-slate-200/80 rounded-3xl" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-28 bg-slate-200/80 rounded-3xl" />
          <div className="h-28 bg-slate-200/80 rounded-3xl" />
          <div className="h-28 bg-slate-200/80 rounded-3xl" />
        </div>
        <div className="h-96 bg-white rounded-3xl border border-slate-100" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* EN-TÊTE BOUTIQUE + LIEN DE PARTAGE */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Store size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  {brandInfo.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Boutique en ligne
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-0.5">
                Ajoutez vos articles, suivez votre stock et encaissez vos clients en boutique ou en ligne.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => businessId && fetchData(businessId, true)}
              disabled={refreshing}
              className="bg-slate-100 hover:bg-slate-200/80 text-slate-700 px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="Mettre à jour la liste"
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>

            {/* <button
              type="button"
              onClick={openPosModal}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Banknote size={17} /> Vente en boutique
            </button> */}

            
          </div>
        </div>

        {/* Barre lien public + Navigation par onglets */}
        <div className="pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Onglets */}
          <div className="inline-flex bg-slate-100 p-1.5 rounded-2xl w-full md:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab("products")}
              className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === "products"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Package size={16} />
              Articles &amp; Stock
              <span className="bg-slate-200/80 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">
                {products.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("sales")}
              className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                activeTab === "sales"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Receipt size={16} />
              Commandes
              {pendingCount > 0 ? (
                <span className="bg-amber-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                  {pendingCount} à traiter
                </span>
              ) : (
                <span className="bg-slate-200/80 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">
                  {sales.length}
                </span>
              )}
            </button>
          </div>

          
        </div>
      </div>

      {/* ALERTE COMMANDES EN ATTENTE (quand on est sur l'onglet Produits) */}
      {activeTab === "products" && pendingCount > 0 && (
        <div className="bg-indigo-50 border border-indigo-200/80 text-indigo-950 px-5 py-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Clock size={18} />
            </div>
            <p className="text-sm font-medium">
              Vous avez <strong className="font-bold">{pendingCount} commande{pendingCount > 1 ? "s" : ""}</strong> en attente de retrait ou d&apos;encaissement.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab("sales");
              setOrderStatusFilter("pending");
            }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            Voir les commandes
          </button>
        </div>
      )}

      {/* ALERTE STOCK FAIBLE / RUPTURE */}
      {alertStockCount > 0 && activeTab === "products" && (
        <div className="bg-amber-50 border border-amber-200/80 text-amber-950 px-5 py-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle size={18} />
            </div>
            <div>
              <p className="text-sm font-bold">
                Attention au stock sur {alertStockCount} article
                {alertStockCount > 1 ? "s" : ""}
              </p>
              <p className="text-xs text-amber-800">
                {outOfStockProducts.length > 0 &&
                  `${outOfStockProducts.length} en rupture • `}
                {lowStockProducts.length > 0 &&
                  `${lowStockProducts.length} bientôt épuisé(s)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStockFilter((prev) => (prev === "low" ? "all" : "low"))}
            className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            {stockFilter === "low" ? "Afficher tout le catalogue" : "Afficher ces articles"}
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* ONGLET 1 : COMMANDES & VENTES                             */}
      {/* ========================================================= */}
      {activeTab === "sales" && (
        <div className="space-y-6">
          {/* Chiffres clés simples */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <span className="text-xs font-semibold text-slate-500">
                Total encaissé
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                {totalSalesRevenue.toFixed(2)} <span className="text-base font-bold text-slate-500">TND</span>
              </h2>
              <p className="text-xs text-emerald-600 font-medium mt-1">
                {paidCount} vente{paidCount > 1 ? "s" : ""} finalisée{paidCount > 1 ? "s" : ""}
              </p>
            </div>

            <div className="bg-amber-50/70 rounded-3xl p-5 border border-amber-200/80 shadow-xs">
              <span className="text-xs font-semibold text-amber-800">
                À encaisser / Retraits
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-amber-950 mt-1">
                {pendingCount}
              </h2>
              <p className="text-xs text-amber-800 mt-1">
                Commandes réservées en attente
              </p>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-500">
                  Vente directe en magasin
                </span>
                <p className="text-xs text-slate-500 mt-1">
                  Un client paie directement sur place ? Enregistrez sa vente en 2 clics.
                </p>
              </div>
              <button
                type="button"
                onClick={openPosModal}
                className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus size={15} /> Ouvrir la caisse
              </button>
            </div>
          </div>

          {/* Liste des commandes */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-2xl w-fit">
                {[
                  { id: "all", label: `Toutes (${sales.length})` },
                  { id: "pending", label: `En attente (${pendingCount})` },
                  { id: "paid", label: `Payées (${paidCount})` },
                  { id: "canceled", label: `Annulées (${canceledCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() =>
                      setOrderStatusFilter(
                        tab.id as "all" | "pending" | "paid" | "canceled"
                      )
                    }
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      orderStatusFilter === tab.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-80">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Chercher un client, code retrait, article..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            {filteredSales.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <Receipt size={36} className="mx-auto text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">
                  Aucune commande ne correspond à votre recherche
                </p>
                <p className="text-xs text-slate-400">
                  Essayez un autre filtre ou partagez le lien de votre boutique pour recevoir vos premières commandes.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSales.map((sale) => {
                  const rel = formatRelativeDays(sale.created_at);
                  const isOverdue = sale.status === "pending" && rel.diffDays > 7;
                  const cleanWa = (sale.client_phone || "").replace(/[^0-9]/g, "");

                  return (
                    <div
                      key={sale.id}
                      className={`p-4 sm:p-5 rounded-2xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        isOverdue
                          ? "border-rose-200 bg-rose-50/30"
                          : sale.status === "pending"
                          ? "border-amber-200/80 bg-amber-50/20"
                          : "border-slate-200/80 bg-white hover:bg-slate-50/50"
                      }`}
                    >
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="bg-slate-900 text-white text-xs font-bold px-3 py-1 rounded-xl inline-flex items-center gap-1.5 font-mono">
                            <Ticket size={13} /> {sale.pickup_code || sale.invoice_number}
                          </span>
                          <h4 className="font-bold text-sm text-slate-900">
                            {sale.client_name}
                          </h4>

                          {isOverdue ? (
                            <span className="bg-rose-100 text-rose-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                              À relancer (+ de 7 jours)
                            </span>
                          ) : (
                            <span
                              className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                sale.status === "paid"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : sale.status === "canceled"
                                  ? "bg-slate-100 text-slate-500"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {sale.status === "paid"
                                ? "Payée"
                                : sale.status === "canceled"
                                ? "Annulée"
                                : "En attente"}
                            </span>
                          )}

                          {sale.promo_code && (
                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                              <Tag size={11} /> {sale.promo_code} (-
                              {Number(sale.discount_amount || 0).toFixed(2)} TND)
                            </span>
                          )}
                        </div>

                        {Array.isArray(sale.items) && sale.items.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {sale.items.map((item, idx) => (
                              <span
                                key={idx}
                                className="bg-slate-100 text-slate-700 text-xs font-semibold px-2.5 py-1 rounded-lg"
                              >
                                {item.quantity} × {item.product_name}
                              </span>
                            ))}
                          </div>
                        )}

                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>Tél : {sale.client_phone}</span>
                          <span>•</span>
                          <span>
                            {new Date(sale.created_at).toLocaleDateString("fr-FR")} ({rel.text})
                          </span>
                          <span>•</span>
                          <span>Paiement : {sale.payment_method}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-2.5 flex-wrap pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                        <span className="font-black text-base text-slate-900 mr-1">
                          {Number(sale.total_amount).toFixed(2)} TND
                        </span>

                        <div className="flex items-center gap-2 flex-wrap">
                          {cleanWa && (
                            <a
                              href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                                `Bonjour ${sale.client_name} 👋, votre commande ${
                                  sale.pickup_code
                                } (${Number(sale.total_amount).toFixed(2)} TND) chez ${
                                  brandInfo.name
                                } est prête !`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                              title="Envoyer un message WhatsApp au client"
                            >
                              <MessageSquare size={14} /> WhatsApp
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedSaleForInvoice(sale)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <FileText size={14} /> Reçu
                          </button>

                          {sale.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => requestMarkAsPaid(sale)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                              >
                                <CheckCircle2 size={15} /> Encaisser
                              </button>
                              <button
                                type="button"
                                onClick={() => requestCancelSale(sale)}
                                className="bg-white hover:bg-rose-50 text-rose-600 px-3 py-2 rounded-xl text-xs font-semibold transition border border-rose-200 cursor-pointer"
                              >
                                Annuler
                              </button>
                            </>
                          )}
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

      {/* ========================================================= */}
      {/* ONGLET 2 : ARTICLES & STOCK                               */}
      {/* ========================================================= */}
      {activeTab === "products" && (
        <div className="space-y-5">
          {/* Résumé du stock en langage clair */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <span className="text-xs font-semibold text-slate-500">
                Articles en stock
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <h3 className="text-2xl font-black text-slate-900">
                  {catalogMetrics.totalUnits}
                </h3>
                <span className="text-xs text-slate-500">
                  pièces sur {products.length} modèle{products.length > 1 ? "s" : ""}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <span className="text-xs font-semibold text-slate-500">
                Valeur totale en boutique
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {catalogMetrics.retailValue.toFixed(2)}{" "}
                <span className="text-sm font-bold text-slate-500">TND</span>
              </h3>
            </div>

            <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  Bénéfice estimé du stock
                </span>
                <TrendingUp size={16} className="text-emerald-400" />
              </div>
              <h3 className="text-2xl font-black text-emerald-400 mt-1">
                +{catalogMetrics.potentialMargin.toFixed(2)}{" "}
                <span className="text-sm font-bold">TND</span>
              </h3>
            </div>
          </div>

          {/* Barre de recherche & filtres */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Rechercher un article, une catégorie ou collection..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Filtres de stock */}
                <button
              type="button"
              onClick={openProductModalForCreate}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-2xl text-sm font-bold flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Plus size={17} /> Nouvel article
            </button>
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  {[
                    { id: "all", label: "Tous" },
                    { id: "low", label: `Stock faible (${lowStockProducts.length + outOfStockProducts.length})` },
                    { id: "out", label: `Rupture (${outOfStockProducts.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStockFilter(f.id as "all" | "low" | "out")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        stockFilter === f.id
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Choix vue Grille / Liste */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setProductViewMode("grid")}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      productViewMode === "grid"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                    title="Affichage en cartes"
                  >
                    <LayoutGrid size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductViewMode("list")}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      productViewMode === "list"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                    title="Affichage en liste rapide"
                  >
                    <List size={16} />
                  </button>
                </div>
              </div>
            </div>

            {/* Catégories */}
            {productCategories.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {productCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedProdCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                      selectedProdCategory === cat
                        ? "bg-indigo-600 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Liste vide */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200/80 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingBag size={30} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  {products.length === 0
                    ? "Votre catalogue est encore vide"
                    : "Aucun article trouvé"}
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  {products.length === 0
                    ? "Ajoutez vos premiers articles avec photos et prix pour commencer à vendre en ligne."
                    : "Modifiez vos filtres ou votre recherche pour voir vos articles."}
                </p>
              </div>
              {products.length === 0 ? (
                <button
                  type="button"
                  onClick={openProductModalForCreate}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-2xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Plus size={17} /> Ajouter mon premier article
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProductSearch("");
                    setSelectedProdCategory("Tous");
                    setStockFilter("all");
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : productViewMode === "grid" ? (
            /* VUE GRILLE (CARTES) */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProducts.map((prod) => {
                const isOut = prod.stock <= 0;
                const isLow = prod.stock > 0 && prod.stock <= 3;
                const productImages =
                  Array.isArray(prod.images) && prod.images.length > 0
                    ? prod.images
                    : prod.image_url
                    ? [prod.image_url]
                    : [];
                const safeImg = safeHttpUrl(productImages[0]);
                const unitMargin =
                  Number(prod.price) - (Number(prod.cost_price) || 0);

                return (
                  <div
                    key={prod.id}
                    className={`bg-white rounded-3xl border shadow-xs overflow-hidden flex flex-col justify-between group transition hover:shadow-md ${
                      isOut
                        ? "border-rose-200"
                        : isLow
                        ? "border-amber-200"
                        : "border-slate-200/80"
                    }`}
                  >
                    <div>
                      <div className="h-52 w-full overflow-hidden bg-slate-100 relative">
                        {safeImg ? (
                          <img
                            src={safeImg}
                            alt={prod.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1">
                            <ShoppingBag size={30} />
                            <span className="text-xs">Aucune photo</span>
                          </div>
                        )}

                        {/* Badge statut stock */}
                        <span
                          className={`absolute top-3 left-3 text-xs font-bold px-3 py-1 rounded-full shadow-xs ${
                            isOut
                              ? "bg-rose-600 text-white"
                              : isLow
                              ? "bg-amber-500 text-white"
                              : "bg-emerald-600/95 text-white"
                          }`}
                        >
                          {isOut
                            ? "Rupture de stock"
                            : isLow
                            ? `Stock faible (${prod.stock})`
                            : `${prod.stock} en stock`}
                        </span>

                        {productImages.length > 1 && (
                          <span className="absolute bottom-3 right-3 bg-black/70 text-white text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                            <Images size={12} /> {productImages.length}
                          </span>
                        )}
                      </div>

                      <div className="p-5 space-y-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="bg-slate-100 text-slate-600 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                            {prod.category}
                          </span>
                          {prod.collection && (
                            <span className="bg-indigo-50 text-indigo-700 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                              {prod.collection}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="font-bold text-base text-slate-900 leading-snug">
                            {prod.name}
                          </h3>
                          <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                            {prod.description || "Aucune description ajoutée."}
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between pt-1">
                          <span className="font-black text-lg text-indigo-600">
                            {Number(prod.price).toFixed(2)} TND
                          </span>
                          {Number(prod.cost_price) > 0 && (
                            <span className="text-xs text-emerald-700 font-semibold">
                              Bénéfice : +{unitMargin.toFixed(2)} TND
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Pied de carte : Stock rapide + Actions */}
                    <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-500 mr-1">
                          Stock :
                        </span>
                        <button
                          type="button"
                          disabled={prod.stock <= 0 || adjustingStockId === prod.id}
                          onClick={() => handleQuickStockAdjust(prod, -1)}
                          className="w-8 h-8 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40"
                          title="Retirer 1"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="text-sm font-bold text-slate-900 min-w-[28px] text-center">
                          {prod.stock}
                        </span>
                        <button
                          type="button"
                          disabled={adjustingStockId === prod.id}
                          onClick={() => handleQuickStockAdjust(prod, 1)}
                          className="w-8 h-8 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40"
                          title="Ajouter 1"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openProductModalForEdit(prod)}
                          className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Edit size={13} /> Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteProduct(prod)}
                          className="p-2 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-xl text-rose-600 transition cursor-pointer"
                          title="Supprimer cet article"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* VUE LISTE COMPACTE */
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
              {filteredProducts.map((prod) => {
                const isOut = prod.stock <= 0;
                const isLow = prod.stock > 0 && prod.stock <= 3;
                const productImages =
                  Array.isArray(prod.images) && prod.images.length > 0
                    ? prod.images
                    : prod.image_url
                    ? [prod.image_url]
                    : [];
                const safeImg = safeHttpUrl(productImages[0]);

                return (
                  <div
                    key={prod.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-14 h-14 rounded-2xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {safeImg ? (
                          <img
                            src={safeImg}
                            alt={prod.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ShoppingBag size={20} className="text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-bold text-sm text-slate-900 truncate">
                            {prod.name}
                          </h4>
                          <span className="bg-slate-100 text-slate-600 text-xs font-medium px-2 py-0.5 rounded-full">
                            {prod.category}
                          </span>
                          {prod.collection && (
                            <span className="bg-indigo-50 text-indigo-700 text-xs font-medium px-2 py-0.5 rounded-full">
                              {prod.collection}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-extrabold text-indigo-600 mt-0.5">
                          {Number(prod.price).toFixed(2)} TND
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            isOut
                              ? "bg-rose-100 text-rose-700"
                              : isLow
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {isOut ? "Rupture" : isLow ? "Stock faible" : "En stock"}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={prod.stock <= 0 || adjustingStockId === prod.id}
                            onClick={() => handleQuickStockAdjust(prod, -1)}
                            className="w-8 h-8 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="text-sm font-bold w-8 text-center">
                            {prod.stock}
                          </span>
                          <button
                            type="button"
                            disabled={adjustingStockId === prod.id}
                            onClick={() => handleQuickStockAdjust(prod, 1)}
                            className="w-8 h-8 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer disabled:opacity-40"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openProductModalForEdit(prod)}
                          className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 cursor-pointer"
                          title="Modifier"
                        >
                          <Edit size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteProduct(prod)}
                          className="p-2 bg-rose-50 hover:bg-rose-100 rounded-xl text-rose-600 cursor-pointer"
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
      )}

      {/* ========================================================= */}
      {/* MODAL CAISSE / VENTE EN BOUTIQUE (POS)                    */}
      {/* ========================================================= */}
      {isPosModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="font-extrabold text-lg text-slate-900">
                  Caisse — Vente en boutique
                </h2>
                <p className="text-xs text-slate-500">
                  Touchez les articles achetés par le client, puis validez le paiement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPosModalOpen(false)}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 flex-1 min-h-0 overflow-hidden">
              {/* Colonne gauche : choix articles */}
              <div className="p-5 overflow-y-auto md:border-r border-slate-100 space-y-3">
                <div className="relative sticky top-0 bg-white pb-2 z-10">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-3 text-slate-400"
                  />
                  <input
                    type="text"
                    value={posSearch}
                    onChange={(e) => setPosSearch(e.target.value)}
                    placeholder="Rechercher un article disponible..."
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {posFilteredProducts.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-10">
                    Aucun article disponible en stock.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {posFilteredProducts.map((prod) => {
                      const img = safeHttpUrl(
                        (Array.isArray(prod.images) && prod.images[0]) || prod.image_url
                      );
                      return (
                        <button
                          key={prod.id}
                          type="button"
                          onClick={() => addToPosCart(prod)}
                          className="w-full text-left p-3 rounded-2xl border border-slate-200/80 bg-white hover:bg-indigo-50/50 hover:border-indigo-300 transition cursor-pointer flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                              {img ? (
                                <img
                                  src={img}
                                  alt={prod.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ShoppingBag size={16} className="text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-sm text-slate-900 truncate">
                                {prod.name}
                              </h4>
                              <span className="text-xs text-slate-500">
                                {prod.stock} restant{prod.stock > 1 ? "s" : ""}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-extrabold text-sm text-indigo-600">
                              {Number(prod.price).toFixed(2)} TND
                            </span>
                            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                              <Plus size={16} />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Colonne droite : panier & paiement */}
              <form
                onSubmit={handleSubmitPosSale}
                className="p-5 bg-slate-50/70 flex flex-col justify-between overflow-y-auto space-y-4"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Ticket en cours ({posCart.reduce((s, c) => s + c.quantity, 0)} article
                      {posCart.reduce((s, c) => s + c.quantity, 0) > 1 ? "s" : ""})
                    </h3>
                    {posCart.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPosCart([])}
                        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Vider
                      </button>
                    )}
                  </div>

                  {posCart.length === 0 ? (
                    <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-400">
                      Sélectionnez des articles à gauche pour composer le ticket.
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-52 overflow-y-auto">
                      {posCart.map((item) => (
                        <div
                          key={item.product.id}
                          className="p-3 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <strong className="text-sm text-slate-900 block truncate">
                              {item.product.name}
                            </strong>
                            <span className="text-xs text-slate-500">
                              {(Number(item.product.price) * item.quantity).toFixed(2)} TND
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => updatePosCartQty(item.product.id, -1)}
                              className="w-7 h-7 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Minus size={13} />
                            </button>
                            <span className="w-6 text-center text-sm font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updatePosCartQty(item.product.id, 1)}
                              className="w-7 h-7 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Plus size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeFromPosCart(item.product.id)}
                              className="w-7 h-7 text-rose-500 hover:bg-rose-50 rounded-lg flex items-center justify-center cursor-pointer ml-1"
                              title="Retirer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Nom du client (optionnel)
                      </label>
                      <input
                        type="text"
                        value={posClientName}
                        onChange={(e) => setPosClientName(e.target.value)}
                        placeholder="Client de passage"
                        className="w-full bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-sm text-slate-900"
                      />
                    </div>
                    <div>
  <label className="block text-xs font-semibold text-slate-600 mb-1">
    Téléphone (optionnel)
  </label>
  <PhoneNumberField
    value={posClientPhone}
    onChange={setPosClientPhone}
    inputClassName="bg-white"
  />
</div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Moyen de paiement
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPosPaymentMethod("Espèces")}
                        className={`py-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-2 cursor-pointer transition ${
                          posPaymentMethod === "Espèces"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <Banknote size={16} /> Espèces
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosPaymentMethod("Carte")}
                        className={`py-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-2 cursor-pointer transition ${
                          posPaymentMethod === "Carte"
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <CreditCard size={16} /> Carte bancaire
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-600">
                      Total à payer
                    </span>
                    <span className="text-2xl font-black text-slate-900">
                      {posTotal.toFixed(2)} TND
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={posCart.length === 0 || posSubmitting}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-2xl text-sm font-bold shadow-md transition cursor-pointer disabled:opacity-50"
                  >
                    {posSubmitting ? "Enregistrement en cours..." : "Encaisser et imprimer le reçu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODALE FACTURE / REÇU IMPRIMABLE                          */}
      {/* ========================================================= */}
      {selectedSaleForInvoice && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <style>{`
            @media print {
              body * { visibility: hidden !important; }
              #printable-invoice, #printable-invoice * { visibility: visible !important; }
              #printable-invoice {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: none !important;
                background: #ffffff !important;
                padding: 24px !important;
                box-shadow: none !important;
                border: none !important;
              }
              .no-print { display: none !important; }
            }
          `}</style>

          <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
            <div className="no-print p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <FileText size={17} className="text-indigo-600" /> Reçu / Facture client
              </span>
              <button
                type="button"
                onClick={() => setSelectedSaleForInvoice(null)}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div
              id="printable-invoice"
              className="p-8 overflow-y-auto space-y-6 bg-white font-sans"
            >
              <div className="flex justify-between items-start border-b border-slate-100 pb-6 gap-4">
                <div>
                  <h2 className="text-xl font-black text-slate-900">
                    FACTURE / REÇU
                  </h2>
                  <p className="text-sm text-indigo-600 font-bold mt-0.5">
                    {selectedSaleForInvoice.invoice_number}
                  </p>
                  {selectedSaleForInvoice.pickup_code && (
                    <span className="inline-block mt-2 bg-slate-100 text-slate-800 text-xs font-mono font-bold px-2.5 py-1 rounded-lg">
                      Code : {selectedSaleForInvoice.pickup_code}
                    </span>
                  )}
                </div>
                <div className="text-right text-xs text-slate-500 space-y-1">
                  <p className="font-bold text-slate-900 text-base">
                    {brandInfo.name}
                  </p>
                  {brandInfo.location && <p>{brandInfo.location}</p>}
                  {brandInfo.whatsapp_number && <p>{brandInfo.whatsapp_number}</p>}
                  <p>
                    Date :{" "}
                    {new Date(selectedSaleForInvoice.created_at).toLocaleDateString(
                      "fr-FR"
                    )}
                  </p>
                </div>
              </div>

              <div className="text-sm space-y-1">
                <span className="text-xs font-bold text-slate-400 uppercase">
                  Client
                </span>
                <p className="font-bold text-slate-900">
                  {selectedSaleForInvoice.client_name}
                </p>
                {selectedSaleForInvoice.client_phone && (
                  <p className="text-xs text-slate-500">
                    Tél : {selectedSaleForInvoice.client_phone}
                  </p>
                )}
              </div>

              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold text-xs">
                  <tr>
                    <th className="p-3 rounded-l-xl">Article</th>
                    <th className="p-3 text-center">Qté</th>
                    <th className="p-3 text-right">Prix unitaire</th>
                    <th className="p-3 text-right rounded-r-xl">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedSaleForInvoice.items &&
                  selectedSaleForInvoice.items.length > 0 ? (
                    selectedSaleForInvoice.items.map((item, i) => (
                      <tr key={i}>
                        <td className="p-3 font-medium text-slate-900">
                          {item.product_name}
                        </td>
                        <td className="p-3 text-center font-bold">
                          {item.quantity}
                        </td>
                        <td className="p-3 text-right">{item.unit_price} TND</td>
                        <td className="p-3 text-right font-bold">
                          {(item.quantity * item.unit_price).toFixed(2)} TND
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="p-3 text-center text-slate-400">
                        Article général
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="flex justify-between items-center pt-4 border-t border-slate-100 text-sm">
                <div className="space-y-1">
                  <span className="text-slate-500 block">
                    Paiement : <strong>{selectedSaleForInvoice.payment_method}</strong>
                  </span>
                  <span className="text-slate-500 block">
                    Statut :{" "}
                    <strong
                      className={
                        selectedSaleForInvoice.status === "paid"
                          ? "text-emerald-600"
                          : selectedSaleForInvoice.status === "canceled"
                          ? "text-rose-600"
                          : "text-amber-600"
                      }
                    >
                      {selectedSaleForInvoice.status === "paid"
                        ? "Payé"
                        : selectedSaleForInvoice.status === "canceled"
                        ? "Annulé"
                        : "En attente"}
                    </strong>
                  </span>
                  {selectedSaleForInvoice.promo_code && (
                    <span className="text-emerald-600 font-semibold block">
                      Code promo ({selectedSaleForInvoice.promo_code}) : -
                      {Number(selectedSaleForInvoice.discount_amount || 0).toFixed(
                        2
                      )}{" "}
                      TND
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-400 uppercase block">
                    Total net
                  </span>
                  <span className="text-2xl font-black text-indigo-600">
                    {Number(selectedSaleForInvoice.total_amount).toFixed(2)} TND
                  </span>
                </div>
              </div>
            </div>

            <div className="no-print p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedSaleForInvoice(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-200 transition cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold transition shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <Printer size={16} /> Imprimer / Enregistrer PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL AJOUT / MODIFICATION ARTICLE (SIMPLIFIÉ & AÉRÉ)     */}
      {/* ========================================================= */}
      {isProductModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-slate-200">
            <div className="p-5 sm:px-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="font-extrabold text-lg text-slate-900">
                  {editingProductId ? "Modifier l'article" : "Ajouter un nouvel article"}
                </h2>
                <p className="text-xs text-slate-500">
                  Renseignez les photos, le prix et le stock disponible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSaveProduct}
              className="p-5 sm:p-6 overflow-y-auto space-y-6"
            >
              {/* 1. PHOTOS */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-slate-800">
                    1. Photos de l&apos;article ({pImages.length}/8)
                  </label>
                  {pImages.length > 1 && (
                    <span className="text-xs text-slate-500">
                      Touchez ★ pour choisir l&apos;image principale
                    </span>
                  )}
                </div>

                {pImages.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {pImages.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`relative aspect-square rounded-2xl overflow-hidden border bg-slate-100 ${
                          idx === 0
                            ? "border-indigo-600 ring-2 ring-indigo-600/25"
                            : "border-slate-200"
                        }`}
                      >
                        <img
                          src={safeHttpUrl(imgUrl)}
                          alt={`Photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />

                        {idx === 0 ? (
                          <span className="absolute bottom-1.5 left-1.5 bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                            Principale
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleMakePrimaryImage(idx)}
                            className="absolute bottom-1.5 left-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-indigo-600 cursor-pointer transition"
                            title="Mettre en photo principale"
                          >
                            <Star size={13} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer transition"
                          title="Retirer cette photo"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="relative overflow-hidden bg-slate-900 hover:bg-slate-800 text-white py-3 px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition">
                    {uploadingFile ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        {uploadProgress ? `Envoi ${uploadProgress}...` : "Envoi..."}
                      </>
                    ) : (
                      <>
                        <Upload size={16} />
                        {pImages.length > 0 ? "Ajouter des photos" : "Choisir dans la galerie"}
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*,.heic,.heif"
                      multiple
                      disabled={uploadingFile}
                      onChange={handlePhoneImageUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="relative overflow-hidden bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 py-3 px-4 rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition">
                    {uploadingFile ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> Envoi...
                      </>
                    ) : (
                      <>
                        <Camera size={16} /> Prendre une photo
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      disabled={uploadingFile}
                      onChange={handlePhoneImageUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={pExtraUrl}
                    onChange={(e) => setPExtraUrl(e.target.value)}
                    placeholder="Ou collez un lien d'image (https://...)"
                    className="flex-1 border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddExtraImageUrl}
                    disabled={!pExtraUrl.trim()}
                    className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Ajouter
                  </button>
                </div>
              </div>
              {/* VIDÉO INSTAGRAM REEL */}
<div className="space-y-2.5 pt-4 border-t border-slate-100">
  <div className="flex items-center justify-between">
    <label className="text-sm font-bold text-slate-800 flex items-center gap-2">
      <Film size={16} className="text-pink-600" />
      Vidéo Instagram Reel (optionnel)
    </label>
    {pReelUrl && (
      <button
        type="button"
        onClick={() => setPReelUrl("")}
        className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
      >
        Retirer
      </button>
    )}
  </div>

  <input
    type="url"
    value={pReelUrl}
    onChange={(e) => setPReelUrl(e.target.value)}
    placeholder="Collez le lien du Reel (ex: https://www.instagram.com/reel/...)"
    className={`w-full border bg-slate-50 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none ${
      hasInvalidReelInput
        ? "border-rose-400 focus:border-rose-500"
        : "border-slate-200 focus:border-indigo-500"
    }`}
  />

  <p className="text-[11px] text-slate-500">
    Sur Instagram : <strong>Partager → Copier le lien</strong> (le compte doit être public).
  </p>

  {hasInvalidReelInput && (
    <p className="text-xs font-semibold text-rose-600">
      Ce lien ne ressemble pas à un Reel ou post Instagram valide.
    </p>
  )}

  {parsedReel && (
    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 max-w-[260px]">
      <iframe
        src={parsedReel.embedUrl}
        className="w-full h-[360px] border-0"
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
        loading="lazy"
        title="Aperçu Reel Instagram"
      />
    </div>
  )}
</div>

              {/* 2. INFOS ARTICLE */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <label className="text-sm font-bold text-slate-800 block">
                  2. Description de l&apos;article
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nom de l&apos;article *
                  </label>
                  <input
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Ex: Robe en lin beige"
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-600">
                      Catégorie
                    </label>
                    <input
                      type="text"
                      value={pCategory}
                      onChange={(e) => setPCategory(e.target.value)}
                      placeholder="Ex: Robes"
                      className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {allProductCatSuggestions.slice(0, 6).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPCategory(cat)}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                            pCategory === cat
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-600">
                      Collection (optionnel)
                    </label>
                    <input
                      type="text"
                      value={pCollection}
                      onChange={(e) => setPCollection(e.target.value)}
                      placeholder="Ex: Été, Nouvelle Collection..."
                      className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {allCollectionSuggestions.slice(0, 5).map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() =>
                            setPCollection((prev) => (prev === col ? "" : col))
                          }
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                            pCollection === col
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {col}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Détails pour vos clients (matière, tailles, coupe...)
                  </label>
                  <textarea
                    value={pDescription}
                    onChange={(e) => setPDescription(e.target.value)}
                    placeholder="Ex: 100% coton léger, disponible en S, M et L..."
                    className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 h-20 resize-none focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* 3. PRIX & STOCK */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <label className="text-sm font-bold text-slate-800 block">
                  3. Prix &amp; Quantité en stock
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Prix de vente (TND) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pPrice}
                      onChange={(e) => setPPrice(e.target.value)}
                      placeholder="120.00"
                      className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Prix d&apos;achat (TND)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pCostPrice}
                      onChange={(e) => setPCostPrice(e.target.value)}
                      placeholder="55.00"
                      className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Quantité en stock *
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={pStock}
                      onChange={(e) => setPStock(e.target.value)}
                      placeholder="15"
                      className="w-full border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                      required
                    />
                  </div>
                </div>

                {pPrice && (
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-500">
                      Bénéfice estimé par article vendu :
                    </span>
                    <span
                      className={
                        modalUnitMargin >= 0 ? "text-emerald-600" : "text-rose-600"
                      }
                    >
                      {modalUnitMargin >= 0 ? "+" : ""}
                      {modalUnitMargin.toFixed(2)} TND ({modalMarginPct.toFixed(0)}%)
                    </span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingFile}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl text-sm font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? "Enregistrement..."
                    : editingProductId
                    ? "Enregistrer les modifications"
                    : "Publier l'article"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* FENÊTRE DE CONFIRMATION DOUCE (REMPLACE window.confirm)   */}
      {/* ========================================================= */}
      {confirmDialog && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="space-y-2">
              <h3 className="text-lg font-extrabold text-slate-900">
                {confirmDialog.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {confirmDialog.message}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirm}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold text-white transition shadow-xs cursor-pointer disabled:opacity-50 ${
                  confirmDialog.tone === "emerald"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {confirmBusy ? "Traitement..." : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}