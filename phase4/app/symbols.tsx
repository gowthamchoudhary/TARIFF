import { Wheat, Zap, Gem, Cpu } from "lucide-react";
import { colors, codes } from "./game";
export function Good({ i, white = false }: { i: number; white?: boolean }) {
  const I = [Wheat, Zap, Gem, Cpu][i];
  return <I color={white ? "white" : colors[i]} size={22} strokeWidth={2.7} />;
}
export function Flag({ i }: { i: number }) {
  return <span className={"flag " + codes[i]} />;
}
