import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ConnectionPage from "./pages/ConnectionPage";
import ContactsPage from "./pages/ContactsPage";
import NewCampaignPage from "./pages/NewCampaignPage";
import CampaignDashboard from "./pages/CampaignDashboard";
import CampaignDetail from "./pages/CampaignDetail";
import { AppErrorBoundary } from "./components/AppErrorBoundary";

const queryClient = new QueryClient();

function Nav() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <nav className="border-b bg-background">
      <div className="container mx-auto flex items-center gap-2 p-4">
        <span className="font-bold text-lg mr-6">WA Marketing</span>
        <NavLink to="/" className={linkClass}>
          Connection
        </NavLink>
        <NavLink to="/contacts" className={linkClass}>
          Contacts
        </NavLink>
        <NavLink to="/campaigns/new" className={linkClass}>
          New Campaign
        </NavLink>
        <NavLink to="/campaigns" className={linkClass}>
          Campaigns
        </NavLink>
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <div className="min-h-screen bg-background text-foreground">
            <Nav />
            <main className="container mx-auto p-6">
              <Routes>
                <Route path="/" element={<ConnectionPage />} />
                <Route path="/contacts" element={<ContactsPage />} />
                <Route path="/campaigns/new" element={<NewCampaignPage />} />
                <Route path="/campaigns" element={<CampaignDashboard />} />
                <Route path="/campaigns/:id" element={<CampaignDetail />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </QueryClientProvider>
    </AppErrorBoundary>
  );
}
