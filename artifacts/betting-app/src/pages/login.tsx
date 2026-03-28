import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Link, useLocation } from "wouter";
import { useLogin, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Activity, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";

const loginSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const [_, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema)
  });

  const loginMutation = useLogin({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        setLocation("/dashboard");
      },
      onError: (err: any) => {
        setServerError(err?.error || "Invalid username or password");
      }
    }
  });

  const onSubmit = (data: LoginForm) => {
    setServerError(null);
    loginMutation.mutate({ data });
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4">
      {/* Background with abstract generated image and overlay */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <img 
          src={`${import.meta.env.BASE_URL}images/auth-bg.png`} 
          alt="Abstract geometric background" 
          className="w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-background/80 backdrop-blur-[2px]" />
        <div className="absolute inset-0 bg-gradient-radial from-transparent to-background" />
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="w-full max-w-md z-10"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-primary/20 flex items-center justify-center mb-4 box-glow">
            <Activity className="w-8 h-8 text-primary" />
          </div>
          <h1 className="font-display text-4xl font-black tracking-tight text-glow">Predict<span className="text-primary">X</span></h1>
          <p className="text-muted-foreground mt-2 font-medium tracking-wide uppercase text-sm">The Future of Speculation</p>
        </div>

        <Card className="border-border/50 bg-card/60 backdrop-blur-xl">
          <CardHeader>
            <CardTitle>Welcome Back</CardTitle>
            <CardDescription>Enter your credentials to access your account</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              
              {serverError && (
                <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center gap-3 text-destructive text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <p>{serverError}</p>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground/90">Username</label>
                <Input 
                  {...register("username")} 
                  placeholder="Enter your username"
                  error={!!errors.username}
                />
                {errors.username && <p className="text-xs text-destructive">{errors.username.message}</p>}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-foreground/90">Password</label>
                <Input 
                  type="password"
                  {...register("password")} 
                  placeholder="••••••••"
                  error={!!errors.password}
                />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              <Button 
                type="submit" 
                className="w-full h-12 text-base mt-2" 
                isLoading={loginMutation.isPending}
              >
                Log In
              </Button>

              <p className="text-center text-sm text-muted-foreground pt-4">
                Don't have an account?{" "}
                <Link href="/register" className="text-primary font-semibold hover:underline decoration-primary/50 underline-offset-4">
                  Register here
                </Link>
              </p>
            </form>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
