import * as React from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetMe } from "@workspace/api-client-react";
import { Activity } from "lucide-react";
import { motion } from "framer-motion";

// Pages
import NotFound from "@/pages/not-found";
import Login from "@/pages/login";
import Register from "@/pages/register";
import Dashboard from "@/pages/dashboard";
import { Layout } from "@/components/layout";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthRouter() {
  const [location, setLocation] = useLocation();
  const { data: user, isLoading, error } = useGetMe();

  React.useEffect(() => {
    if (!isLoading) {
      const isAuthRoute = location === "/login" || location === "/register";
      if (error && !isAuthRoute) {
        setLocation("/login");
      } else if (user && isAuthRoute) {
        setLocation("/dashboard");
      } else if (user && location === "/") {
        setLocation("/dashboard");
      } else if (error && location === "/") {
        setLocation("/login");
      }
    }
  }, [user, isLoading, error, location, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background">
        <motion.div 
          animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="flex flex-col items-center"
        >
          <Activity className="w-12 h-12 text-primary mb-4" />
          <div className="text-primary font-display font-bold tracking-widest text-sm uppercase">Loading PredictX...</div>
        </motion.div>
      </div>
    );
  }

  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/dashboard">
        <Layout>
          <Dashboard />
        </Layout>
      </Route>
      {/* Root path is handled by the redirect above, but we provide a fallback */}
      <Route path="/">
        <div className="min-h-screen bg-background" />
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthRouter />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
