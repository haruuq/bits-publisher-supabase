import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AuthProvider from "./lib/AuthProvider";
import SiteLayout from "./site/SiteLayout";
import Home from "./site/pages/Home";
import About from "./site/pages/About";
import Activities from "./site/pages/Activities";
import Events from "./site/pages/Events";
import News from "./site/pages/News";
import ArticleReader from "./site/pages/ArticleReader";
import Join from "./site/pages/Join";
import Contact from "./site/pages/Contact";
import NotFound from "./site/pages/NotFound";
import ArticlePreview from "./site/pages/ArticlePreview";

// The admin area (editor, dashboard, auth) is code-split so public visitors never download it.
const AdminGate = lazy(() => import("./admin/AdminGate"));
const AdminLogin = lazy(() => import("./admin/AdminLogin"));
const Dashboard = lazy(() => import("./admin/Dashboard"));
const EditorRoute = lazy(() => import("./admin/EditorRoute"));
const EventsAdmin = lazy(() => import("./admin/EventsAdmin"));
const RecruitmentAdmin = lazy(() => import("./admin/RecruitmentAdmin"));
const TeamAdmin = lazy(() => import("./admin/TeamAdmin"));
const PreviewShell = lazy(() => import("./admin/PreviewShell"));
const SetupHelp = lazy(() => import("./admin/SetupHelp"));

/** Keeps existing shared links of the form /?article=<id> working. */
function LegacyArticleRedirect() {
  const { search } = useLocation();
  const id = new URLSearchParams(search).get("article");
  if (id && /^[\w-]+$/.test(id)) return <Navigate to={`/news/${id}`} replace />;
  return null;
}

const AdminFallback = () => (
  <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#edf7fb", color: "#243447" }} role="status">
    Loading…
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <LegacyArticleRedirect />
      <Suspense fallback={<AdminFallback />}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route index element={<Home />} />
            <Route path="about" element={<About />} />
            <Route path="activities" element={<Activities />} />
            <Route path="events" element={<Events />} />
            <Route path="news" element={<News />} />
            <Route path="news/:id" element={<ArticleReader />} />
            <Route path="preview-article" element={<ArticlePreview />} />
            <Route path="join" element={<Join />} />
            <Route path="contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="admin/login" element={<AdminLogin />} />
          <Route path="admin/setup" element={<SetupHelp />} />
          <Route path="admin" element={<AdminGate />}>
            <Route index element={<Dashboard />} />
            <Route path="events" element={<EventsAdmin />} />
            <Route path="recruitment" element={<RecruitmentAdmin />} />
            <Route path="team" element={<TeamAdmin />} />
            <Route path="preview" element={<PreviewShell />} />
            <Route path="editor" element={<EditorRoute />} />
            <Route path="editor/:id" element={<EditorRoute />} />
          </Route>
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
