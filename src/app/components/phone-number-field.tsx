"use client";

import { useEffect, useState } from "react";

interface CountryOption {
  iso: string;
  name: string;
  flag: string;
  dial: string;
  placeholder: string;
  stripLeadingZero?: boolean;
}

const COUNTRIES: CountryOption[] = [
  { iso: "TN", name: "Tunisie", flag: "🇹🇳", dial: "+216", placeholder: "22 123 456" },
  { iso: "FR", name: "France", flag: "🇫🇷", dial: "+33", placeholder: "6 12 34 56 78", stripLeadingZero: true },
  { iso: "DZ", name: "Algérie", flag: "🇩🇿", dial: "+213", placeholder: "5 51 23 45 67", stripLeadingZero: true },
  { iso: "LY", name: "Libye", flag: "🇱🇾", dial: "+218", placeholder: "91 234 5678", stripLeadingZero: true },
  { iso: "MA", name: "Maroc", flag: "🇲🇦", dial: "+212", placeholder: "6 12 34 56 78", stripLeadingZero: true },
  { iso: "IT", name: "Italie", flag: "🇮🇹", dial: "+39", placeholder: "312 345 6789" },
  { iso: "DE", name: "Allemagne", flag: "🇩🇪", dial: "+49", placeholder: "151 23456789", stripLeadingZero: true },
  { iso: "BE", name: "Belgique", flag: "🇧🇪", dial: "+32", placeholder: "470 12 34 56", stripLeadingZero: true },
  { iso: "CH", name: "Suisse", flag: "🇨🇭", dial: "+41", placeholder: "79 123 45 67", stripLeadingZero: true },
  { iso: "GB", name: "Royaume-Uni", flag: "🇬🇧", dial: "+44", placeholder: "7700 900123", stripLeadingZero: true },
  { iso: "ES", name: "Espagne", flag: "🇪🇸", dial: "+34", placeholder: "612 34 56 78" },
  { iso: "NL", name: "Pays-Bas", flag: "🇳🇱", dial: "+31", placeholder: "6 12345678", stripLeadingZero: true },
  { iso: "CA", name: "Canada", flag: "🇨🇦", dial: "+1", placeholder: "514 123 4567" },
  { iso: "US", name: "États-Unis", flag: "🇺🇸", dial: "+1", placeholder: "201 555 0123" },
  { iso: "AE", name: "Émirats arabes unis", flag: "🇦🇪", dial: "+971", placeholder: "50 123 4567", stripLeadingZero: true },
  { iso: "SA", name: "Arabie saoudite", flag: "🇸🇦", dial: "+966", placeholder: "50 123 4567", stripLeadingZero: true },
  { iso: "QA", name: "Qatar", flag: "🇶🇦", dial: "+974", placeholder: "3312 3456" },
  { iso: "TR", name: "Turquie", flag: "🇹🇷", dial: "+90", placeholder: "532 123 45 67", stripLeadingZero: true },
  { iso: "EG", name: "Égypte", flag: "🇪🇬", dial: "+20", placeholder: "100 123 4567", stripLeadingZero: true },
];

const SORTED_BY_DIAL_LENGTH = [...COUNTRIES].sort(
  (a, b) => b.dial.length - a.dial.length
);

interface PhoneNumberFieldProps {
  value: string;
  onChange: (fullPhone: string) => void;
  required?: boolean;
  placeholder?: string;
  inputClassName?: string;
}

export function PhoneNumberField({
  value,
  onChange,
  required = false,
  placeholder,
  inputClassName = "",
}: PhoneNumberFieldProps) {
  const [countryIso, setCountryIso] = useState("TN");
  const [localInput, setLocalInput] = useState("");

  const selectedCountry =
    COUNTRIES.find((c) => c.iso === countryIso) || COUNTRIES[0];

  // Synchronise si la valeur est vidée ou pré-remplie depuis le parent
  useEffect(() => {
    if (!value) {
      setLocalInput("");
      return;
    }
    const trimmed = value.trim();
    if (trimmed.startsWith("+")) {
      const currentMatches = trimmed.startsWith(selectedCountry.dial);
      const matched = currentMatches
        ? selectedCountry
        : SORTED_BY_DIAL_LENGTH.find((c) => trimmed.startsWith(c.dial));
      if (matched) {
        if (matched.iso !== countryIso) setCountryIso(matched.iso);
        setLocalInput(trimmed.slice(matched.dial.length).trim());
        return;
      }
    }
    setLocalInput(trimmed);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  function formatAndEmit(country: CountryOption, rawLocal: string) {
    const digitsOnly = rawLocal.replace(/\D/g, "");
    const normalized = country.stripLeadingZero
      ? digitsOnly.replace(/^0+/, "")
      : digitsOnly;

    if (!normalized) {
      onChange("");
      return;
    }
    onChange(`${country.dial}${normalized}`);
  }

  function handleLocalChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;

    // Détection automatique si le client colle "+216..." ou "00216..."
    const normalizedPaste = raw.trim().startsWith("00")
      ? `+${raw.trim().slice(2)}`
      : raw.trim();

    if (normalizedPaste.startsWith("+")) {
      const matched = SORTED_BY_DIAL_LENGTH.find((c) =>
        normalizedPaste.startsWith(c.dial)
      );
      if (matched) {
        const rest = normalizedPaste.slice(matched.dial.length).trim();
        setCountryIso(matched.iso);
        setLocalInput(rest);
        formatAndEmit(matched, rest);
        return;
      }
    }

    const cleanedVisual = raw.replace(/[^\d\s-]/g, "");
    setLocalInput(cleanedVisual);
    formatAndEmit(selectedCountry, cleanedVisual);
  }

  function handleCountryChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const nextIso = e.target.value;
    const nextCountry =
      COUNTRIES.find((c) => c.iso === nextIso) || COUNTRIES[0];
    setCountryIso(nextIso);
    formatAndEmit(nextCountry, localInput);
  }

  return (
    <div className="flex items-stretch gap-1.5">
      <select
        aria-label="Indicatif pays"
        value={selectedCountry.iso}
        onChange={handleCountryChange}
        className="border border-slate-200 bg-slate-50 px-2.5 py-2.5 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400 cursor-pointer shrink-0 max-w-[115px]"
      >
        {COUNTRIES.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.flag} {c.dial}
          </option>
        ))}
      </select>

      <input
        type="tel"
        inputMode="tel"
        value={localInput}
        onChange={handleLocalChange}
        placeholder={placeholder || selectedCountry.placeholder}
        required={required}
        minLength={selectedCountry.iso === "TN" ? 8 : 6}
        className={`flex-1 min-w-0 border border-slate-200 bg-slate-50 px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400 ${inputClassName}`}
      />
    </div>
  );
}