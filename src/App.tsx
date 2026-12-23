import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import Navbar from "./components/layout/Navbar";
import Footer from "./components/layout/Footer";
import StickyApplyCTA from "./components/layout/StickyApplyCTA";
import PublicAdvisor from "./components/ui/PublicAdvisor";
import Home from "./pages/Home";
import { AdminAuthProvider } from "./lib/AdminAuthContext";
import { useAdminManifest } from "./lib/adminPwa";
import { EngagementProvider } from "./lib/EngagementContext";
import IntentPrompt from "./components/ui/IntentPrompt";
import LeadCaptureModal from "./components/ui/LeadCaptureModal";
import { Toaster } from "react-hot-toast";

// Home loads eagerly since it's the most common entry point. Every other
// route is code-split so a visitor only downloads the page they asked for -
// e.g. the Loan Calculator's recharts dependency, or the Branch Locator's
// map, never load for someone just reading About or FAQ.
const About = lazy(() => import("./pages/About"));
const Services = lazy(() => import("./pages/Services"));
const Downloads = lazy(() => import("./pages/Downloads"));
const News = lazy(() => import("./pages/News"));
const NewsArticle = lazy(() => import("./pages/NewsArticle"));
const Careers = lazy(() => import("./pages/Careers"));
const Products = lazy(() => import("./pages/Products"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Calculator = lazy(() => import("./pages/Calculator"));
const Branches = lazy(() => import("./pages/Branches"));
const Contact = lazy(() => import("./pages/Contact"));
const Apply = lazy(() => import("./pages/Apply"));
const Faq = lazy(() => import("./pages/Faq"));
const PlaceholderPage = lazy(() => import("./pages/PlaceholderPage"));

// Admin dashboard - a completely separate route tree (no public Navbar/
// Footer/sticky CTA), gated by its own auth provider, code-split as its
// own chunk since it's irrelevant to the vast majority of visitors.
const AdminLogin = lazy(() => import("./pages/admin/AdminLogin"));
const AdminForgotPassword = lazy(() => import("./pages/admin/AdminForgotPassword"));
const AdminResetPassword = lazy(() => import("./pages/admin/AdminResetPassword"));
import { AdminScreenLoader } from "./components/admin/AdminLoader";
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const AdminOverview = lazy(() => import("./pages/admin/AdminOverview"));
const AdminContacts = lazy(() => import("./pages/admin/AdminContacts"));
const AdminLoanApplications = lazy(() => import("./pages/admin/AdminLoanApplications"));
const AdminCareerApplications = lazy(() => import("./pages/admin/AdminCareerApplications"));
const AdminNews = lazy(() => import("./pages/admin/AdminNews"));
const AdminJobs = lazy(() => import("./pages/admin/AdminJobs"));
const AdminNotifications = lazy(() => import("./pages/admin/AdminNotifications"));
const AdminLoanTerms = lazy(() => import("./pages/admin/AdminLoanTerms"));
const AdminBranches = lazy(() => import("./pages/admin/AdminBranches"));
const AdminUsers = lazy(() => import("./pages/admin/AdminUsers"));
const AdminRolePermissions = lazy(() => import("./pages/admin/AdminRolePermissions"));
const AdminLoanRouting = lazy(() => import("./pages/admin/AdminLoanRouting"));
const AdminTasks = lazy(() => import("./pages/admin/AdminTasks"));
const AdminTraining = lazy(() => import("./pages/admin/AdminTraining"));
const AdminAuditTrail = lazy(() => import("./pages/admin/AdminAuditTrail"));

// Staff Performance module
const AdminMyPerformance = lazy(() => import("./pages/admin/AdminMyPerformance"));
const AdminPerformance = lazy(() => import("./pages/admin/AdminPerformance"));
const AdminPerformanceSettings = lazy(() => import("./pages/admin/AdminPerformanceSettings"));
const AdminPerformanceRole = lazy(() => import("./pages/admin/AdminPerformanceRole"));
const AdminPerformanceOrg = lazy(() => import("./pages/admin/AdminPerformanceOrg"));
const AdminPerformanceTargets = lazy(() => import("./pages/admin/AdminPerformanceTargets"));
const AdminPerformanceLevels = lazy(() => import("./pages/admin/AdminPerformanceLevels"));
const AdminPerformanceEntries = lazy(() => import("./pages/admin/AdminPerformanceEntries"));
const AdminPerformanceAppraisals = lazy(() => import("./pages/admin/AdminPerformanceAppraisals"));
const AdminPerformanceImport = lazy(() => import("./pages/admin/AdminPerformanceImport"));
const AdminPerformanceAppraisalReview = lazy(() => import("./pages/admin/AdminPerformanceAppraisalReview"));
const AdminPerformanceReports = lazy(() => import("./pages/admin/AdminPerformanceReports"));
const AdminPerformanceGovernance = lazy(() => import("./pages/admin/AdminPerformanceGovernance"));
const AdminPerformanceOps = lazy(() => import("./pages/admin/AdminPerformanceOps"));
const AdminPerformanceFeedback = lazy(() => import("./pages/admin/AdminPerformanceFeedback"));
const AdminSurveys = lazy(() => import("./pages/admin/AdminSurveys"));
const AdminSurveyBuilder = lazy(() => import("./pages/admin/AdminSurveyBuilder"));
const AdminCampaigns = lazy(() => import("./pages/admin/AdminCampaigns"));
const AdminCampaignBuilder = lazy(() => import("./pages/admin/AdminCampaignBuilder"));
const AdminSurveyTemplate = lazy(() => import("./pages/admin/AdminSurveyTemplate"));
const AdminMySurveys = lazy(() => import("./pages/admin/AdminMySurveys"));
const AdminPerformancePack = lazy(() => import("./pages/admin/AdminPerformancePack"));
const AdminPerformanceCascade = lazy(() => import("./pages/admin/AdminPerformanceCascade"));
const AdminPerformanceSuggestions = lazy(() => import("./pages/admin/AdminPerformanceSuggestions"));
const AdminPerformanceAppraisal = lazy(() => import("./pages/admin/AdminPerformanceAppraisal"));

//ATS
const AdminATS = lazy(() => import("./pages/admin/AdminATS"));
const AdminATSConfig = lazy(() => import("./pages/admin/AdminATSConfig"));
const AdminATSCandidate = lazy(() => import("./pages/admin/AdminATSCandidate"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-mist-200"
        style={{ borderTopColor: "var(--color-ember-500)" }}
      />
    </div>
  );
}

function Shell() {
  return (
    <EngagementProvider>
      <div className="flex min-h-screen flex-col pb-20 lg:pb-0">
        <Navbar />
        <main className="flex-1">
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/services" element={<Services />} />
              <Route path="/products" element={<Products />} />
              <Route path="/products/:slug" element={<ProductDetail />} />
              <Route path="/calculator" element={<Calculator />} />
              <Route path="/branches" element={<Branches />} />
              <Route path="/downloads" element={<Downloads />} />
              <Route path="/news" element={<News />} />
              <Route path="/news/:slug" element={<NewsArticle />} />
              <Route path="/careers" element={<Careers />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/apply" element={<Apply />} />
              <Route path="/faq" element={<Faq />} />
              <Route path="*" element={<PlaceholderPage title="Page Not Found" />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <StickyApplyCTA />
        <PublicAdvisor />
        <IntentPrompt />
        <LeadCaptureModal />
      </div>
      </EngagementProvider>
      );
}

function AdminApp() {
  useAdminManifest(); 
  return (
      <Suspense fallback={<AdminScreenLoader />}>
        <Routes>
          <Route path="login" element={<AdminLogin />} />
          <Route path="forgot-password" element={<AdminForgotPassword />} />
          <Route path="reset-password" element={<AdminResetPassword />} />
          <Route element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="contacts" element={<AdminContacts />} />
            <Route path="loan-applications" element={<AdminLoanApplications />} />
            <Route path="career-applications" element={<AdminCareerApplications />} />
            <Route path="news" element={<AdminNews />} />
            <Route path="jobs" element={<AdminJobs />} />
            <Route path="notifications" element={<AdminNotifications />} />
            <Route path="loan-terms" element={<AdminLoanTerms />} />
            <Route path="branches" element={<AdminBranches />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="role-permissions" element={<AdminRolePermissions />} />
            <Route path="loan-routing" element={<AdminLoanRouting />} />
            <Route path="tasks" element={<AdminTasks />} />
            <Route path="training" element={<AdminTraining />} />
            <Route path="audit-trail" element={<AdminAuditTrail />} />
            <Route path="my-performance" element={<AdminMyPerformance />} />
            <Route path="my-performance/surveys" element={<AdminMySurveys />} />
            <Route path="my-performance/surveys/:surveyId" element={<AdminMySurveys />} />
            <Route path="performance" element={<AdminPerformance />} />
            <Route path="performance/org" element={<AdminPerformanceOrg />} />
            <Route path="performance/targets" element={<AdminPerformanceTargets />} />
            <Route path="performance/levels" element={<AdminPerformanceLevels />} />
            <Route path="performance/entries" element={<AdminPerformanceEntries />} />
            <Route path="performance/import" element={<AdminPerformanceImport />} />
            <Route path="performance/reports" element={<AdminPerformanceReports />} />
            <Route path="performance/governance" element={<AdminPerformanceGovernance />} />
            <Route path="performance/operations" element={<AdminPerformanceOps />} />
            <Route path="performance/feedback" element={<AdminPerformanceFeedback />} />
            <Route path="performance/surveys" element={<AdminSurveys />} />
            <Route path="performance/surveys/campaigns" element={<AdminCampaigns />} />
            <Route path="performance/surveys/campaigns/:campaignId" element={<AdminCampaignBuilder />} />
            <Route path="performance/surveys/templates/:templateId" element={<AdminSurveyTemplate />} />
            <Route path="performance/surveys/:surveyId" element={<AdminSurveyBuilder />} />
            <Route path="performance/cascade" element={<AdminPerformanceCascade />} />
            <Route path="performance/pack" element={<AdminPerformancePack />} />
            <Route path="performance/suggestions" element={<AdminPerformanceSuggestions />} />
            <Route path="performance/appraisals" element={<AdminPerformanceAppraisals />} />
            <Route path="performance/appraisals/:appraisalId" element={<AdminPerformanceAppraisal />} />
            <Route path="performance/appraisals/:appraisalId/review" element={<AdminPerformanceAppraisalReview />} />
            <Route path="performance-settings" element={<AdminPerformanceSettings />} />
            <Route path="performance-settings/roles/:roleId" element={<AdminPerformanceRole />} />
            <Route path="ats" element={<AdminATS />} />
            <Route path="ats/config/:jobId" element={<AdminATSConfig />} />
            <Route path="ats/candidates/:applicationId" element={<AdminATSCandidate />} />
          </Route>
        </Routes>
      </Suspense>
      );
}

      export default function App() {
  return (
      <BrowserRouter>
      {/*
        AdminAuthProvider wraps the whole app, not just /admin/*, so that
        public pages (like the Loan Calculator) can also check whether a
        staff member (admin/loan officer) is currently logged in and show
        them extra fields. It only reads/exposes localStorage-backed state
        and renders no UI of its own, so this doesn't change anything for
        the public routes that don't use it.
      */}
      <AdminAuthProvider>
      <Toaster 
      position="top-right"
      reverseOrder={false}
      gutter={12}
      toastOptions={{
        duration: 4000,
        style: {
          background: "#ffffff",
          color: "#1f2937",
          borderRadius: "16px",
          padding: "14px 18px",
          boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
        },
        success: {
          duration: 4000,
        },
        error: {
          duration: 5000,
        },
      }}
      />
        <ScrollToTop />
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/*" element={<Shell />} />
        </Routes>
      </AdminAuthProvider>
      </BrowserRouter>
      );
}