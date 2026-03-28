import * as React from "react";
import { format } from "date-fns";
import { 
  useListMarkets, 
  usePlaceBet, 
  useGetLeaderboard, 
  useGetMyBets,
  getListMarketsQueryKey,
  getGetMeQueryKey,
  getGetLeaderboardQueryKey,
  getGetMyBetsQueryKey,
  Market
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trophy, TrendingUp, History, Coins, AlertCircle, CheckCircle2 } from "lucide-react";
import { formatPoints, cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/ui/use-toast";

// --- Subcomponents ---

function MarketCard({ market }: { market: Market }) {
  const [selectedOption, setSelectedOption] = React.useState<"A" | "B" | null>(null);
  const [amount, setAmount] = React.useState<string>("");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const placeBetMutation = usePlaceBet({
    mutation: {
      onSuccess: (data) => {
        toast({
          title: "Bet Placed Successfully!",
          description: `You wagered ${amount} pts on ${selectedOption === 'A' ? market.optionA : market.optionB}. New balance: ${data.points}`,
          className: "bg-success/10 border-success text-success-foreground",
        });
        setAmount("");
        setSelectedOption(null);
        // Invalidate relevant queries
        queryClient.invalidateQueries({ queryKey: getListMarketsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMyBetsQueryKey() });
      },
      onError: (err: any) => {
        toast({
          title: "Bet Failed",
          description: err?.error || "Could not place bet.",
          variant: "destructive"
        });
      }
    }
  });

  const handleBet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOption) return;
    const numAmount = parseInt(amount, 10);
    if (isNaN(numAmount) || numAmount <= 0) {
      toast({ title: "Invalid amount", description: "Please enter a valid number.", variant: "destructive" });
      return;
    }
    
    placeBetMutation.mutate({
      data: {
        marketId: market.id,
        option: selectedOption,
        amount: numAmount
      }
    });
  };

  return (
    <Card className="overflow-hidden transition-all duration-300 hover:border-primary/30 group">
      <CardHeader className="pb-4">
        <div className="flex justify-between items-start gap-4">
          <div>
            <CardTitle className="text-xl mb-2">{market.title}</CardTitle>
            <CardDescription className="text-sm leading-relaxed">{market.description}</CardDescription>
          </div>
          <div className="flex flex-col items-end shrink-0">
            <span className="text-xs text-muted-foreground uppercase font-bold tracking-wider mb-1">Pool</span>
            <div className="flex items-center gap-1.5 text-primary bg-primary/10 px-3 py-1 rounded-full border border-primary/20">
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono font-bold text-sm">{formatPoints(market.totalWagered)}</span>
            </div>
          </div>
        </div>
      </CardHeader>
      
      <CardContent>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <Button 
            variant={selectedOption === "A" ? "optionA" : "outline"}
            className={cn("h-16 flex-col gap-1 border-2 border-dashed", selectedOption === "A" && "border-solid bg-accent/15")}
            onClick={() => setSelectedOption(selectedOption === "A" ? null : "A")}
          >
            <span className="text-xs uppercase tracking-widest text-muted-foreground group-hover/btn:text-accent font-bold">Option A</span>
            <span className={cn("font-bold text-lg", selectedOption === "A" ? "text-accent" : "text-foreground")}>{market.optionA}</span>
          </Button>
          
          <Button 
            variant={selectedOption === "B" ? "optionB" : "outline"}
            className={cn("h-16 flex-col gap-1 border-2 border-dashed", selectedOption === "B" && "border-solid bg-primary/15")}
            onClick={() => setSelectedOption(selectedOption === "B" ? null : "B")}
          >
            <span className="text-xs uppercase tracking-widest text-muted-foreground group-hover/btn:text-primary font-bold">Option B</span>
            <span className={cn("font-bold text-lg", selectedOption === "B" ? "text-primary" : "text-foreground")}>{market.optionB}</span>
          </Button>
        </div>

        <AnimatePresence>
          {selectedOption && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <form onSubmit={handleBet} className="pt-4 border-t border-border flex gap-3">
                <div className="relative flex-1">
                  <Coins className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    type="number" 
                    min="1"
                    placeholder="Enter wager amount..."
                    className="pl-9 font-mono"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <Button 
                  type="submit" 
                  className={cn("w-32", selectedOption === "A" ? "bg-accent hover:bg-accent/90" : "bg-primary hover:bg-primary/90")}
                  isLoading={placeBetMutation.isPending}
                >
                  Confirm Bet
                </Button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  );
}

// --- Main Dashboard Page ---

export default function Dashboard() {
  const { data: markets, isLoading: loadingMarkets } = useListMarkets();
  const { data: leaderboard, isLoading: loadingLeaderboard } = useGetLeaderboard();
  const { data: history, isLoading: loadingHistory } = useGetMyBets();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      
      {/* LEFT COLUMN: Markets & History */}
      <div className="lg:col-span-8 space-y-8">
        
        {/* Markets Section */}
        <section>
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 rounded-lg bg-primary/10">
              <TrendingUp className="w-5 h-5 text-primary" />
            </div>
            <h2 className="text-2xl font-display font-bold">Active Markets</h2>
          </div>
          
          <div className="space-y-4">
            {loadingMarkets ? (
              [1,2,3].map(i => (
                <Card key={i} className="h-48 animate-pulse bg-card/50" />
              ))
            ) : markets?.length === 0 ? (
              <Card className="p-12 flex flex-col items-center justify-center text-center border-dashed">
                <AlertCircle className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                <h3 className="text-lg font-bold">No Active Markets</h3>
                <p className="text-muted-foreground">Check back later for new betting opportunities.</p>
              </Card>
            ) : (
              markets?.map(m => <MarketCard key={m.id} market={m} />)
            )}
          </div>
        </section>

        {/* History Section */}
        <section>
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 rounded-lg bg-secondary">
              <History className="w-5 h-5 text-foreground" />
            </div>
            <h2 className="text-2xl font-display font-bold">My Bets</h2>
          </div>
          
          <Card className="overflow-hidden">
            {loadingHistory ? (
              <div className="p-8 text-center text-muted-foreground">Loading history...</div>
            ) : history?.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                <History className="w-8 h-8 mb-3 opacity-20" />
                <p>You haven't placed any bets yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-muted-foreground uppercase bg-secondary/30">
                    <tr>
                      <th className="px-6 py-4 font-semibold">Market</th>
                      <th className="px-6 py-4 font-semibold">Selection</th>
                      <th className="px-6 py-4 font-semibold text-right">Wager</th>
                      <th className="px-6 py-4 font-semibold text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {history?.map((bet) => (
                      <tr key={bet.id} className="hover:bg-secondary/20 transition-colors">
                        <td className="px-6 py-4 font-medium text-foreground">{bet.marketTitle}</td>
                        <td className="px-6 py-4">
                          <span className={cn("px-2 py-1 text-xs font-bold rounded-md", 
                            bet.option === "A" ? "bg-accent/10 text-accent border border-accent/20" : "bg-primary/10 text-primary border border-primary/20"
                          )}>
                            Option {bet.option}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-mono font-bold">
                          {formatPoints(bet.amount)}
                        </td>
                        <td className="px-6 py-4 text-right text-muted-foreground text-xs">
                          {format(new Date(bet.placedAt), "MMM d, HH:mm")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </section>
      </div>

      {/* RIGHT COLUMN: Leaderboard */}
      <div className="lg:col-span-4 space-y-8">
        <section className="sticky top-24">
          <div className="flex items-center gap-2 mb-6">
            <div className="p-2 rounded-lg bg-gold/10">
              <Trophy className="w-5 h-5 text-gold" />
            </div>
            <h2 className="text-2xl font-display font-bold">Top Bettors</h2>
          </div>
          
          <Card className="border-border shadow-2xl shadow-gold/5 bg-gradient-to-b from-card to-card/50">
            <div className="p-1">
              {loadingLeaderboard ? (
                <div className="p-8 text-center text-muted-foreground">Loading ranks...</div>
              ) : leaderboard?.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">No data yet.</div>
              ) : (
                <ul className="divide-y divide-border/30">
                  {leaderboard?.map((entry, idx) => {
                    const isTop3 = idx < 3;
                    const rankColor = 
                      idx === 0 ? "text-gold bg-gold/10 border-gold/20" : 
                      idx === 1 ? "text-silver bg-silver/10 border-silver/20" : 
                      idx === 2 ? "text-bronze bg-bronze/10 border-bronze/20" : 
                      "text-muted-foreground bg-secondary/50 border-transparent";

                    return (
                      <li key={entry.username} className={cn("flex items-center justify-between p-4", isTop3 ? "bg-secondary/10" : "")}>
                        <div className="flex items-center gap-4">
                          <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-sm border", rankColor)}>
                            {entry.rank}
                          </div>
                          <span className={cn("font-semibold", isTop3 ? "text-foreground" : "text-foreground/80")}>
                            {entry.username}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-bold text-primary">{formatPoints(entry.points)}</span>
                          <span className="text-[10px] text-muted-foreground block -mt-1 uppercase">pts</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </section>
      </div>

    </div>
  );
}
