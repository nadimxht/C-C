import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function POST(req: Request) {
  try {
    const {
      slug,
      items,
      clientName,
      clientPhone,
      paymentMethod,
      promoCode,
      checkPromoOnly,
    } = await req.json();

    if (!slug || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Panier invalide." }, { status: 400 });
    }

    if (!checkPromoOnly && (!clientName?.trim() || !clientPhone?.trim())) {
      return NextResponse.json(
        { error: "Veuillez renseigner votre nom et téléphone." },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: settings } = await supabaseAdmin
      .from("business_settings")
      .select("business_id")
      .ilike("slug", decodeURIComponent(String(slug)).trim())
      .maybeSingle();

    if (!settings) {
      return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 });
    }

    const productIds = items.map((i: any) => i.product_id).filter(Boolean);
    const { data: dbProducts } = await supabaseAdmin
      .from("store_products")
      .select("id, name, price, stock")
      .eq("business_id", settings.business_id)
      .in("id", productIds);

    if (!dbProducts || dbProducts.length === 0) {
      return NextResponse.json({ error: "Articles introuvables." }, { status: 400 });
    }

    const prodMap = new Map(dbProducts.map((p) => [p.id, p]));
    let serverSubtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
        return NextResponse.json({ error: "Quantité invalide." }, { status: 400 });
      }
      const dbProd = prodMap.get(item.product_id);
      if (!dbProd) {
        return NextResponse.json(
          { error: "Un article du panier n'existe plus." },
          { status: 400 }
        );
      }
      if (!checkPromoOnly && qty > dbProd.stock) {
        return NextResponse.json(
          { error: `Stock insuffisant pour ${dbProd.name}.` },
          { status: 409 }
        );
      }

      const unitPrice = Number(dbProd.price);
      serverSubtotal += unitPrice * qty;
      verifiedItems.push({
        product_id: dbProd.id,
        product_name: dbProd.name,
        quantity: qty,
        unit_price: unitPrice,
      });
    }

    serverSubtotal = Number(serverSubtotal.toFixed(2));
    let discountAmount = 0;
    let finalTotal = serverSubtotal;
    let appliedPromo: {
      code: string;
      discount_type: "percent" | "fixed";
      discount_value: number;
      min_purchase: number;
    } | null = null;

    if (promoCode && String(promoCode).trim()) {
      const codeClean = String(promoCode).trim().toUpperCase();
      const { data: promo } = await supabaseAdmin
        .from("promo_codes")
        .select("*")
        .eq("business_id", settings.business_id)
        .eq("code", codeClean)
        .eq("is_active", true)
        .maybeSingle();

      if (!promo) {
        return NextResponse.json(
          { error: "Code promo invalide ou inactif." },
          { status: 400 }
        );
      }
      if (promo.expires_at && new Date(promo.expires_at) < new Date()) {
        return NextResponse.json(
          { error: "Ce code promo a expiré." },
          { status: 400 }
        );
      }
      if (promo.min_purchase && serverSubtotal < Number(promo.min_purchase)) {
        return NextResponse.json(
          {
            error: `Montant minimum requis pour ce code : ${Number(
              promo.min_purchase
            ).toFixed(2)} TND.`,
          },
          { status: 400 }
        );
      }

      if (promo.discount_type === "percent") {
        discountAmount = Math.min(
          serverSubtotal,
          serverSubtotal * (Number(promo.discount_value) / 100)
        );
      } else {
        discountAmount = Math.min(serverSubtotal, Number(promo.discount_value));
      }

      discountAmount = Number(discountAmount.toFixed(2));
      finalTotal = Math.max(0, Number((serverSubtotal - discountAmount).toFixed(2)));

      appliedPromo = {
        code: promo.code,
        discount_type: promo.discount_type,
        discount_value: Number(promo.discount_value),
        min_purchase: Number(promo.min_purchase || 0),
      };
    }

    if (checkPromoOnly) {
      return NextResponse.json({
        promo: appliedPromo,
        subtotal: serverSubtotal,
        discountAmount,
        finalTotal,
      });
    }

    const pickupCode = `BK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const invoiceNumber = `FAC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const { error: insertErr } = await supabaseAdmin.from("store_sales").insert([
      {
        business_id: settings.business_id,
        invoice_number: invoiceNumber,
        pickup_code: pickupCode,
        client_name: clientName.trim().slice(0, 100),
        client_phone: clientPhone.trim().slice(0, 30),
        total_amount: finalTotal,
        discount_amount: discountAmount,
        promo_code: appliedPromo ? appliedPromo.code : null,
        payment_method: paymentMethod === "Carte" ? "Carte" : "Espèces",
        status: "pending",
        items: verifiedItems,
      },
    ]);

    if (insertErr) throw new Error(insertErr.message);

    return NextResponse.json({
      success: true,
      pickupCode,
      subtotal: serverSubtotal,
      discountAmount,
      totalAmount: finalTotal,
      promoCode: appliedPromo?.code || null,
    });
  } catch (err: any) {
    console.error("Erreur POST /api/public/store/checkout:", err);
    return NextResponse.json(
      { error: "Erreur lors de la commande." },
      { status: 500 }
    );
  }
}