"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X, Smartphone } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PwaInstallPrompt() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {});
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;

    if (isStandalone) return;

    try {
      if (localStorage.getItem("pwa_prompt_dismissed") === "1") return;
    } catch {
      // ignore
    }

    setDismissed(false);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    // Detect iOS Safari
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      setShowIosGuide(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("pwa_prompt_dismissed", "1");
    } catch {
      // ignore
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setDismissed(true);
    }
  };

  // Only show the install banner inside /admin for the brand owner
  const isAdminRoute = pathname?.startsWith("/admin");
  if (!isAdminRoute || dismissed || (!deferredPrompt && !showIosGuide)) {
    return null;
  }

  return (
    <div className="print:hidden fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:w-96 z-50 bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-slate-700 flex items-start gap-3 animate-in slide-in-from-bottom duration-200">
      <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
        <Smartphone size={18} />
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-black">Installer l&apos;application Admin</p>
          <button
            type="button"
            onClick={handleDismiss}
            className="text-slate-400 hover:text-white cursor-pointer"
            aria-label="Fermer"
          >
            <X size={15} />
          </button>
        </div>

        {deferredPrompt ? (
          <>
            <p className="text-[11px] text-slate-300 leading-snug">
              Ajoutez la boutique sur votre écran d&apos;accueil pour gérer vos commandes en 1 clic.
            </p>
            <button
              type="button"
              onClick={handleInstall}
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Download size={13} /> Installer maintenant
            </button>
          </>
        ) : (
          <p className="text-[11px] text-slate-300 leading-snug">
            Sur iPhone : touchez{" "}
            <span className="inline-flex items-center gap-0.5 font-bold text-white">
              <Share size={11} /> Partager
            </span>{" "}
            en bas puis <strong>&quot;Sur l&apos;écran d&apos;accueil&quot;</strong>.
          </p>
        )}
      </div>
    </div>
  );
}