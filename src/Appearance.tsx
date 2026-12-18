import { useEffect, useLayoutEffect, useState } from 'react'
import { t } from './text'

const choices = ['system', 'classic', 'ink', 'paper', 'sage', 'midnight', 'neon'] as const
type Theme = (typeof choices)[number]
const dark = window.matchMedia('(prefers-color-scheme: dark)')

function preference(): Theme {
  try {
    const value = localStorage.getItem('editorTheme')
    return choices.find((theme) => theme === value) ?? 'classic'
  } catch {
    return 'classic'
  }
}

export function useAppearance() {
  const [theme, setTheme] = useState(preference)
  const [preview, setPreview] = useState<Theme>()
  const [darkMode, setDarkMode] = useState(dark.matches)
  useEffect(() => {
    const update = () => setDarkMode(dark.matches)
    dark.addEventListener('change', update)
    return () => dark.removeEventListener('change', update)
  }, [])
  const system = darkMode ? 'midnight' : 'classic'
  const current = preview ?? theme
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = current === 'system' ? system : current
  }, [current, system])

  function save() {
    setTheme(current)
    try {
      localStorage.setItem('editorTheme', current)
    } catch {
      // Keep the choice for this session when storage is unavailable.
    }
  }
  return { current, system, setPreview, save }
}

export function Appearance({ current, system, setPreview }: ReturnType<typeof useAppearance>) {
  return (
    <div className="theme-options" role="radiogroup" aria-labelledby="heading">
      {choices.map((theme) => (
        <label key={theme}>
          <input
            type="radio"
            name="theme"
            checked={theme === current}
            onChange={() => setPreview(theme)}
          />
          {t[theme]}
          <svg data-theme={theme === 'system' ? system : theme} aria-hidden="true" viewBox="0 0 85 34">
            <rect width="85" height="34" fill="var(--workspace)" />
            <rect x="6" y="5" width="40" height="24" fill="var(--cell)" />
            <path d="M6 5h8v8H6zM38 21h8v8h-8z" fill="var(--block)" />
            <path d="M6 13h40v8H6z" fill="var(--run)" />
            <path d="M6 5h40v24H6zM14 5v24M22 5v24M30 5v24M38 5v24M6 13h40M6 21h40"
              fill="none" stroke="var(--rule)" strokeWidth=".7" />
            <rect x="14" y="13" width="8" height="8" fill="var(--cursor)" stroke="var(--grid-accent)" strokeWidth="2" />
            <rect x="52" y="5" width="27" height="24" rx="2" fill="var(--surface)" />
            <path d="M56 10h19M56 15h12" stroke="var(--text)" strokeWidth="2" />
            <rect x="56" y="20" width="19" height="5" rx="1" fill="var(--accent)" />
          </svg>
        </label>
      ))}
    </div>
  )
}
