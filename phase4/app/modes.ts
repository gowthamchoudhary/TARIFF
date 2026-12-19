export const difficulties = ["Easy", "Normal", "Hard"];
export function threat(round: number, total = 3, difficulty = 1) {
  const final = round === total;
  const war = final || round % 2 === 0;
  const climate = final || !war;
  const damage = (final ? 40 : war ? 20 : 10) + 10 * difficulty;
  return {
    war,
    climate,
    damage,
    label: final ? "Both " + damage : (war ? "War " : "Climate ") + damage,
    detail: final
      ? "Climate " + damage + ", then war " + damage
      : (war ? "War " : "Climate ") + damage,
  };
}
