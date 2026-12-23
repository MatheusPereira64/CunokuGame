import { lazy, Suspense, useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { applyA11yClasses, useA11y } from "@/lib/accessibility";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/contexts/i18n-context";
import { UpdateAvailableDialog } from "@/components/UpdateAvailableDialog";
import { WebFreshness } from "@/components/AppInviteDialog";
import { FriendPresence } from "@/hooks/use-friend-presence";
import { PushBridge } from "@/components/PushToggle";
import Home from "@/pages/Home";
import Game from "@/pages/Game";
import JoinInvite from "@/pages/JoinInvite";
import NotFound from "@/pages/not-found";
import PublicProfile from "@/pages/PublicProfile";
import Stats from "@/pages/Stats";

// Páginas abertas de vez em quando: carregadas só quando alguém entra nelas
const Admin = lazy(() => import("@/pages/Admin"));
const Challenge = lazy(() => import("@/pages/Challenge"));
const Privacy = lazy(() => import("@/pages/Privacy"));
const Support = lazy(() => import("@/pages/Support"));
const DeleteAccount = lazy(() => import("@/pages/DeleteAccount"));
import { parseInviteCode } from "@shared/invite";
import { challengePathFromUrl } from "@/lib/challengeLink";
import { isNativeApp } from "@/lib/gameServer";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/join/:code">{(params) => <JoinInvite code={params.code ?? ""} />}</Route>
      <Route path="/desafio/:code">
        {(params) => (
          <Suspense fallback={null}>
            <Challenge code={params.code ?? ""} />
          </Suspense>
        )}
      </Route>
      <Route path="/game/:code" component={Game} />
      <Route path="/p/:nickname">{(params) => <PublicProfile nickname={params.nickname ?? ""} />}</Route>
      <Route path="/estatisticas" component={Stats} />
      <Route path="/privacidade">
        {() => (
          <Suspense fallback={null}>
            <Privacy />
          </Suspense>
        )}
      </Route>
      <Route path="/suporte">
        {() => (
          <Suspense fallback={null}>
            <Support />
          </Suspense>
        )}
      </Route>
      <Route path="/excluir-conta">
        {() => (
          <Suspense fallback={null}>
            <DeleteAccount />
          </Suspense>
        )}
      </Route>
      <Route path="/admin">
        {() => (
          <Suspense fallback={null}>
            <Admin />
          </Suspense>
        )}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function DeepLinkListener() {
  useEffect(() => {
    if (!isNativeApp()) return;
    let remove: (() => void) | undefined;
    void import("@capacitor/app")
      .then(({ App }) => App.addListener("appUrlOpen", ({ url }) => {
        const challenge = challengePathFromUrl(url);
        if (challenge) return window.location.assign(challenge);
        const code = parseInviteCode(url);
        if (code) window.location.assign(`/join/${code}`);
      }))
      .then((handle) => {
        remove = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);
    return () => remove?.();
  }, []);
  return null;
}

function App() {
  const a11y = useA11y();
  useEffect(() => applyA11yClasses(a11y), [a11y]);
  return (
    // "user" segue o sistema; a opção do jogo corta o movimento mesmo com o sistema permitindo
    <MotionConfig reducedMotion={a11y.reduceMotion ? "always" : "user"}>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <TooltipProvider>
          <Toaster />
          {/* App (APK/IPA): oferece baixar a versão nova. Site: está sempre na última, só confere o cache */}
          {isNativeApp() ? <UpdateAvailableDialog /> : <WebFreshness />}
          <FriendPresence />
          <PushBridge />
          <DeepLinkListener />
          <Router />
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
