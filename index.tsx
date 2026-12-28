import React, { Component, ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Global emergency refresh & cache clearing utility accessible from UI or console
(window as any).__forceAppReload = async () => {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.unregister().catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Error clearing caches during reload:', err);
  }
  window.location.reload();
};

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

// Robust Error Boundary to prevent white screen and provide instant recovery
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: any): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an issue:", error, errorInfo);
  }

  handleRestart = () => {
    try {
      localStorage.removeItem('repair_shop_user');
      localStorage.removeItem('repair_shop_view');
    } catch {}
    if ((window as any).__forceAppReload) {
      (window as any).__forceAppReload();
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6 text-center font-sans" dir="rtl">
          <div className="max-w-md w-full bg-slate-800/90 border border-slate-700/80 p-8 rounded-3xl shadow-2xl backdrop-blur-xl">
            <div className="w-16 h-16 bg-sky-500/20 text-sky-400 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl font-bold">
              ⚡
            </div>
            <h2 className="text-xl font-black mb-2 text-white">إعادة تشغيل التطبيق</h2>
            <p className="text-slate-300 text-sm mb-6 leading-relaxed">
              حدث تنبيه تشغيل عابر في متصفحك. انقر على الزر أدناه لتفريغ الذاكرة المؤقتة وتشغيل التطبيق فورياً.
            </p>
            <button
              onClick={this.handleRestart}
              className="w-full py-3.5 px-6 bg-gradient-to-r from-sky-500 to-primary-600 hover:from-sky-400 hover:to-primary-500 text-white font-extrabold rounded-2xl shadow-lg shadow-sky-500/25 transition-all cursor-pointer"
            >
              تشغيل التطبيق الآن
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Handle Service Worker Registration cleanly
if ('serviceWorker' in navigator) {
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isDevOrPreview = 
    isInIframe ||
    window.location.hostname.includes('localhost') || 
    window.location.hostname.includes('127.0.0.1') ||
    window.location.hostname.includes('ais-') ||
    window.location.hostname.includes('run.app') ||
    window.location.hostname.includes('usercontent.goog') ||
    window.location.port === '3000';

  if (isDevOrPreview) {
    // In dev / preview / iframe environments, unregister service workers so live code updates and HMR are never blocked
    navigator.serviceWorker.getRegistrations().then(regs => {
      for (const reg of regs) {
        reg.unregister().catch(() => {});
      }
    }).catch(() => {});
  } else {
    // In production standalone PWA, register with auto-update listener
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js')
        .then((reg) => {
          reg.update().catch(() => {});
          
          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  // New version ready, skip waiting
                  newWorker.postMessage({ type: 'SKIP_WAITING' });
                }
              });
            }
          });
          console.log('PWA ServiceWorker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('PWA ServiceWorker registration note:', err);
        });

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
    });
  }
}