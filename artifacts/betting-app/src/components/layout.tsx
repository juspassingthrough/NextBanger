import * as React from "react";
import { Link, useLocation } from "wouter";
import { useGetMe, useLogout, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Coins, Activity } from "lucide-react";
import { formatPoints } from "@/lib/utils";
import { Button } from "./ui/button";

export function Layout({ children }: { children: React.ReactNode }) {
  const [_, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { data: user } = useGetMe({ query: { retry: false } });
  
  const logoutMutation = useLogout({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setLocation("/login");
      }
    }
  });

  if (!user) return <>{children}</>;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
              <Activity className="w-5 h-5 text-primary" />
            </div>
            <span className="font-display font-bold text-xl tracking-tight">Predict<span className="text-primary">X</span></span>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="hidden sm:flex items-center gap-2 px-4 py-1.5 rounded-full bg-secondary/50 border border-border">
              <Coins className="w-4 h-4 text-primary" />
              <span className="font-mono font-bold text-primary">{formatPoints(user.points)}</span>
              <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider ml-1">Pts</span>
            </div>
            
            <div className="flex items-center gap-4 border-l border-border pl-6">
              <div className="flex flex-col items-end">
                <span className="text-sm font-semibold leading-none">{user.username}</span>
                <span className="text-xs text-muted-foreground mt-1">Rank pending</span>
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                onClick={() => logoutMutation.mutate()}
                isLoading={logoutMutation.isPending}
                title="Log out"
                className="text-muted-foreground hover:text-destructive"
              >
                <LogOut className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  );
}
