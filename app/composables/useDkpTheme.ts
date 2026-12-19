// app/composables/useDkpTheme.ts
import { watch } from 'vue'
import { useCookie } from '#app'

export const useDkpTheme = () => {
  // Nessun default: evita Set-Cookie su SSR anonimo (preserva cache Cloudflare Edge)
  const currentTheme = useCookie<'dark' | 'sepia' | null>('dkp_theme', {
    maxAge: 31536000, // 1 anno
    sameSite: 'lax',
    path: '/'
  })

  const applyTheme = (theme: 'dark' | 'sepia') => {
    if (import.meta.client) {
      const html = document.documentElement
      if (theme === 'sepia') {
        html.classList.add('theme-sepia')
        html.classList.remove('dark')
      } else {
        html.classList.remove('theme-sepia')
        html.classList.add('dark')
      }
    }
  }

  const toggleTheme = () => {
    const next = (currentTheme.value || 'dark') === 'dark' ? 'sepia' : 'dark'
    currentTheme.value = next
    applyTheme(next)
  }

  // Applica immediatamente lato client
  if (import.meta.client) {
    applyTheme(currentTheme.value)
  }

  // Sincronizza i cambiamenti se il cookie cambia
  watch(currentTheme, (newTheme) => {
    applyTheme(newTheme)
  })

  return { currentTheme, toggleTheme }
}