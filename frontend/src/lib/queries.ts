"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, qs } from "@/lib/api";
import type { Client, Dashboard, Industry, ProductPage, Profile, Quote, QuoteSummary } from "@/lib/types";

export const keys = {
  profile: ["me"] as const,
  industries: (q = "") => ["industries", q] as const,
  clients: (q = "") => ["clients", q] as const,
  products: (industryId: string, q: string, page: number, size: number) =>
    ["products", industryId, q, page, size] as const,
  quotes: (f: object) => ["quotes", f] as const,
  quote: (id: string) => ["quote", id] as const,
  dashboard: ["dashboard"] as const,
};

export function useProfile() {
  return useQuery({ queryKey: keys.profile, queryFn: () => api.get<Profile>("/me"), staleTime: 5 * 60_000 });
}

export function useIndustries(q = "") {
  return useQuery({
    queryKey: keys.industries(q),
    queryFn: () => api.get<Industry[]>(`/industries${qs({ q })}`),
    placeholderData: keepPreviousData,
  });
}

export function useClients(q = "") {
  return useQuery({
    queryKey: keys.clients(q),
    queryFn: () => api.get<Client[]>(`/clients${qs({ q })}`),
    placeholderData: keepPreviousData,
  });
}

export function useProducts(industryId: string | null, q: string, page = 1, size = 20) {
  return useQuery({
    queryKey: keys.products(industryId ?? "", q, page, size),
    enabled: Boolean(industryId),
    queryFn: () =>
      api.get<ProductPage>(`/products${qs({ industry_id: industryId, q, page, page_size: size })}`),
    placeholderData: keepPreviousData,
  });
}

export function useQuotes(f: { q?: string; industry_id?: string; status?: string }) {
  return useQuery({
    queryKey: keys.quotes(f),
    queryFn: () => api.get<QuoteSummary[]>(`/quotes${qs(f)}`),
    placeholderData: keepPreviousData,
  });
}

export function useQuote(id: string | null) {
  return useQuery({
    queryKey: keys.quote(id ?? ""),
    enabled: Boolean(id),
    retry: false,
    queryFn: () => api.get<Quote>(`/quotes/${id}`),
  });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>("/dashboard") });
}

/** Debounce simples para campos de busca. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
