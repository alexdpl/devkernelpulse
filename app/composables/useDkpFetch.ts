import type { UseFetchOptions } from 'nuxt/app'

export function useDkpAdminFetch<T>(url: string | (() => string), options: UseFetchOptions<T> = {}) {
  const headers = import.meta.server ? useRequestHeaders(['cookie']) : undefined
  return useFetch<T>(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...headers,
      ...(options.headers as Record<string, string>)
    }
  })
}

export function $dkpAdmin<T>(url: string, options: Parameters<typeof $fetch<T>>[1] = {}) {
  return $fetch<T>(url, {
    credentials: 'include',
    ...options
  })
}