"use client";

import { Search } from "lucide-react";
import { FormEvent } from "react";

interface SearchBarProps {
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function SearchBar({ value, loading, onChange, onSubmit }: SearchBarProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!loading && value.trim().length >= 2) onSubmit();
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-4xl" aria-label="Company research">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Company name</span>
          <Search
            aria-hidden="true"
            className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
          />
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={loading}
            autoComplete="organization"
            maxLength={100}
            placeholder="Enter a company name, e.g. NVIDIA"
            className="h-14 w-full rounded-md border border-line bg-panel/90 pl-12 pr-4 text-base text-white placeholder:text-muted/80 transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </label>
        <button
          type="submit"
          disabled={loading || value.trim().length < 2}
          className="h-14 min-w-36 rounded-md border border-emerald-500 bg-emerald-500/10 px-7 font-medium text-emerald-300 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:border-line disabled:bg-panel disabled:text-muted"
        >
          {loading ? "Researching…" : "Research"}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">
        Enter a publicly traded company name or ticker. Results use live sources.
      </p>
    </form>
  );
}
