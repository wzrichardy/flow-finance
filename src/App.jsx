import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from '@/lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import { I18nProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';

// Welcome
import Welcome from '@/pages/Welcome';

// Auth pages
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';

// App pages
import AppLayout from '@/components/layout/AppLayout';
import Dashboard from '@/pages/Dashboard';
import Transactions from '@/pages/Transactions';
import Investments from '@/pages/Investments';
import Budgets from '@/pages/Budgets';
import Accounts from '@/pages/Accounts';
import Reports from '@/pages/Reports';
import Insights from '@/pages/Insights';
import SettingsPage from '@/pages/SettingsPage';
import AIAssistant from '@/pages/AIAssistant';
import Cards from '@/pages/Cards';
import Goals from '@/pages/Goals';
import FinancialCalendar from '@/pages/FinancialCalendar';
import Timeline from '@/pages/Timeline';
import NetWorth from '@/pages/NetWorth';
import GlobalSearch from '@/pages/GlobalSearch';
import FinancialPlanning from '@/pages/FinancialPlanning';
import Integrations from '@/pages/Integrations';
import Analytics from '@/pages/Analytics';
import PlannerPage from '@/pages/Planner';
import WishlistPage from '@/pages/Wishlist';
import Subscriptions from '@/pages/Subscriptions';
import Notifications from '@/pages/Notifications';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
            <span className="text-white font-bold text-xl">F</span>
          </div>
          <div className="w-8 h-8 border-4 border-violet-200 border-t-violet-600 rounded-full animate-spin"></div>
        </div>
      </div>
    );
  }

  if (authError?.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }

  return (
    <Routes>
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/investments" element={<Investments />} />
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/cards" element={<Cards />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/calendar" element={<FinancialCalendar />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/net-worth" element={<NetWorth />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/assistant" element={<AIAssistant />} />
          <Route path="/search" element={<GlobalSearch />} />
          <Route path="/planning" element={<FinancialPlanning />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/integrations" element={<Integrations />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <ThemeProvider>
          <I18nProvider>
            <Router>
              <ScrollToTop />
              <AuthenticatedApp />
            </Router>
            <Toaster />
          </I18nProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
