import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from "react-error-boundary";
import "@github/spark/spark"

import App from './App.tsx'
import { ErrorFallback } from './ErrorFallback.tsx'
import { ThemeProvider } from './contexts/theme-context.tsx'
import { clearAccessRedirect } from './lib/auth'

import "./main.css"
import "./styles/theme.css"
import "./index.css"

clearAccessRedirect()

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary FallbackComponent={ErrorFallback}>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </ErrorBoundary>
)
