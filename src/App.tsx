import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAppLayout } from './lib/appLayout';
import { trackPageView } from './lib/analytics';
import Header from './components/Header';
import Footer from './components/Footer';
import ChatWidget from './components/ChatWidget';
import HomePage from './pages/HomePage';
import ListingsPage from './pages/ListingsPage';
import ListingDetailPage from './pages/ListingDetailPage';
import AgentPage from './pages/AgentPage';
import SearchPage from './pages/SearchPage';
import ListPropertyPage from './pages/ListPropertyPage';
import ListingSuccessPage from './pages/ListingSuccessPage';
import ConveyancersPage from './pages/ConveyancersPage';
import ListConveyancerPage from './pages/ListConveyancerPage';
import MakeOfferPage from './pages/MakeOfferPage';
import SellerPortalPage from './pages/SellerPortalPage';
import BuyerConsentPage from './pages/BuyerConsentPage';
import PrivacyPage from './pages/PrivacyPage';
import FaqPage from './pages/FaqPage';
import TermsPage from './pages/TermsPage';
import DisclaimerPage from './pages/DisclaimerPage';
import CookiesPage from './pages/CookiesPage';
import CalculatorsPage from './pages/calculators/CalculatorsPage';
import GetAppPage from './pages/GetAppPage';
import InstallBanner from './components/app/InstallBanner';

// The phone app (docs/app.md): its frame and screens load only on phones,
// so computers never download them.
const AppShell = lazy(() => import('./app/AppShell'));
const HomeScreen = lazy(() => import('./app/screens/HomeScreen'));
const HomesScreen = lazy(() => import('./app/screens/HomesScreen'));
const HomeScreenDetail = lazy(() => import('./app/screens/HomeScreenDetail'));
const SavedScreen = lazy(() => import('./app/screens/SavedScreen'));
const AskScreen = lazy(() => import('./app/screens/AskScreen'));

// Pages that look the same on phones and computers: on phones they show
// inside the app frame (Back header and tab bar).
const SHARED_ROUTES: Array<[string, JSX.Element]> = [
  ['/agent/:slug', <AgentPage />],
  ['/search', <SearchPage />],
  ['/list-property', <ListPropertyPage />],
  ['/listing-success', <ListingSuccessPage />],
  ['/conveyancers', <ConveyancersPage />],
  ['/list-conveyancer', <ListConveyancerPage />],
  ['/calculators', <CalculatorsPage />],
  ['/calculators/bond-repayment', <CalculatorsPage />],
  ['/calculators/affordability', <CalculatorsPage />],
  ['/calculators/cost-of-buying', <CalculatorsPage />],
  ['/make-offer', <MakeOfferPage />],
  ['/seller', <SellerPortalPage />],
  ['/offer-consent', <BuyerConsentPage />],
  ['/privacy', <PrivacyPage />],
  ['/faq', <FaqPage />],
  ['/terms', <TermsPage />],
  ['/disclaimer', <DisclaimerPage />],
  ['/cookies', <CookiesPage />],
  ['/app', <GetAppPage />],
];

export default function App() {
  const location = useLocation();
  const app = useAppLayout();

  // SPA routing means navigation never triggers a real page load, so GA
  // never sees anything past the first page unless we send it manually.
  useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);

  if (app) {
    return (
      <Suspense fallback={<div className="min-h-screen" style={{ background: '#0d1b12' }} />}>
      <AppShell>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/listings" element={<HomesScreen />} />
          <Route path="/listing/:id" element={<HomeScreenDetail />} />
          <Route path="/saved" element={<SavedScreen />} />
          <Route path="/ask" element={<AskScreen />} />
          {SHARED_ROUTES.map(([path, el]) => <Route key={path} path={path} element={el} />)}
        </Routes>
      </AppShell>
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-grad-dark">
      <Header />
      <main className="flex-1">
        {location.pathname === '/' && <InstallBanner />}
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/listings" element={<ListingsPage />} />
          <Route path="/listing/:id" element={<ListingDetailPage />} />
          <Route path="/agent/:slug" element={<AgentPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/list-property" element={<ListPropertyPage />} />
          <Route path="/listing-success" element={<ListingSuccessPage />} />
          <Route path="/conveyancers" element={<ConveyancersPage />} />
          <Route path="/list-conveyancer" element={<ListConveyancerPage />} />
          <Route path="/calculators" element={<CalculatorsPage />} />
          <Route path="/calculators/bond-repayment" element={<CalculatorsPage />} />
          <Route path="/calculators/affordability" element={<CalculatorsPage />} />
          <Route path="/calculators/cost-of-buying" element={<CalculatorsPage />} />
          <Route path="/make-offer" element={<MakeOfferPage />} />
          <Route path="/seller" element={<SellerPortalPage />} />
          <Route path="/offer-consent" element={<BuyerConsentPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/disclaimer" element={<DisclaimerPage />} />
          <Route path="/cookies" element={<CookiesPage />} />
          <Route path="/app" element={<GetAppPage />} />
          {/* Phone-app screens: on a computer, the nearest website page. */}
          <Route path="/saved" element={<Navigate to="/listings" replace />} />
          <Route path="/ask" element={<Navigate to="/search" replace />} />
        </Routes>
      </main>
      <Footer />
      {/* Not on /app: the bubble would cover the install steps. */}
      {location.pathname !== '/app' && <ChatWidget />}
    </div>
  );
}
