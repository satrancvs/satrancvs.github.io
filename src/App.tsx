import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { initAnalytics, trackPageView } from './lib/analytics';
import Index from './pages/Index';
// Yazı sayfası (ArticleBody, oyun oynatıcıları, yazı gövdeleri) ayrı pakettedir: ana sayfa bunları indirmez.
const Post = lazy(() => import('./pages/Post'));
import NotFound from './pages/NotFound';
// MODULE_IMPORTS_START
// MODULE_IMPORTS_END

const queryClient = new QueryClient();

initAnalytics();

const PageViewTracker = () => {
  const { pathname, search } = useLocation();
  useEffect(() => {
    // Başlık rota değişiminden sonra güncelleniyor; bir sonraki karede oku.
    const id = requestAnimationFrame(() => trackPageView(pathname + search));
    return () => cancelAnimationFrame(id);
  }, [pathname, search]);
  return null;
};

const AppRoutes = () => (
  <Suspense fallback={null}>
  <Routes>
    <Route path="/" element={<Index />} />
    {/* MODULE_ROUTES_START */}
    {/* MODULE_ROUTES_END */}
    <Route path="/:slug" element={<Post />} />
    <Route path="/:slug/:chapter" element={<Post />} />
    <Route path="*" element={<NotFound />} />
  </Routes>
  </Suspense>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    {/* MODULE_PROVIDERS_START */}
    {/* MODULE_PROVIDERS_END */}
    <TooltipProvider>
      <Toaster />
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <PageViewTracker />
        <AppRoutes />
      </BrowserRouter>
    </TooltipProvider>
    {/* MODULE_PROVIDERS_CLOSE */}
  </QueryClientProvider>
);

export default App;
export { AppRoutes };
