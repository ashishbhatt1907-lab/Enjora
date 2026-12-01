import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
} from 'react'

const ThemeContext = createContext(null)

function getSystemTheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function getSavedTheme() {
  try {
    const savedTheme = window.localStorage.getItem('theme')
    return savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : null
  } catch (error) {
    console.warn('[ThemeProvider] Theme preference could not be read:', error)
    return null
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => getSavedTheme() ?? getSystemTheme())

  const toggleTheme = useCallback(() => {
    setTheme((currentTheme) => (currentTheme === 'light' ? 'dark' : 'light'))
  }, [])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.body.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    document.body.style.colorScheme = theme

    try {
      window.localStorage.setItem('theme', theme)
    } catch (error) {
      console.warn('[ThemeProvider] Theme preference could not be saved:', error)
    }
  }, [theme])

  useLayoutEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => {
      if (getSavedTheme() === null) setTheme(getSystemTheme())
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider')
  }
  return context
}
