import { useRef } from 'react'
import { Check, Moon, Settings, Sun } from 'lucide-react'

import { useT, type Language } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'

// Language, theme and account actions live behind one button instead of
// sitting in every header.
export function SettingsMenu({ children }: { children?: React.ReactNode }) {
  const { language, setLanguage, t } = useT()
  const { theme, toggle } = useTheme()
  const menu = useRef<HTMLDetailsElement>(null)
  const close = () => menu.current?.removeAttribute('open')
  const languages: { value: Language; label: string }[] = [
    { value: 'en', label: 'English' },
    { value: 'hi', label: 'हिंदी' },
    { value: 'te', label: 'తెలుగు' },
  ]
  const item = 'hover:bg-accent flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm'

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label="Settings"
        className="border-input hover:bg-accent flex size-9 cursor-pointer list-none items-center justify-center rounded-md border [&::-webkit-details-marker]:hidden"
      >
        <Settings className="size-4" />
      </summary>
      <div className="bg-popover text-popover-foreground absolute right-0 z-50 mt-2 w-52 rounded-md border p-1 shadow-md">
        <p className="text-muted-foreground px-3 pt-2 pb-1 text-xs font-medium">{t('lang.label')}</p>
        {languages.map((l) => (
          <button key={l.value} type="button" className={item} onClick={() => { setLanguage(l.value); close() }}>
            {l.label}
            {language === l.value && <Check className="size-4" />}
          </button>
        ))}
        <div className="my-1 border-t" />
        <button type="button" className={item} onClick={() => { toggle(); close() }}>
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </button>
        {children && <div className="my-1 border-t" />}
        {children}
      </div>
    </details>
  )
}
