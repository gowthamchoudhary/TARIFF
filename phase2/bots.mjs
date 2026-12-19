export const styles = ['Builder', 'Trader', 'Hoarder']
export const style = (id, seed) => styles[(id + seed) % 3]

// One decision per seat per beat. Only public state is used.
export function plan(s, beat, seed) {
  const quotes = [...s.prices]
  const orders = [],
    taken = new Set()
  for (let j = 0; j < 8; j++) {
    const i = (j + seed + s.round + beat) % 8,
      n = s.nations[i]
    if (!n.bot || !n.pop) continue
    const kind = style(i, seed),
      builder = kind === 'Builder',
      trader = kind === 'Trader'
    const action = (name, ...args) => orders.push([i, name, ...args])
    const resource = i >> 1
    const target = s.round % 2 === 1 && s.round !== (s.total ?? 3) ? 1 : 2
    if (beat === 0) {
      action('tariff', (i + 1) % 8, builder ? 10 : trader ? 0 : 25)
      if (n.goods[resource] > 3) action('trade', resource, 0)
    } else if (beat === 1) {
      const good = trader ? 3 : builder ? target : 0
      const price = Math.min(90, s.prices[good] + (trader ? 0 : 5))
      if (n.cash >= 2 * price) action('offer', good, 2, price)
    } else if (beat === 2 || beat === 5) {
      const deals = s.nations
        .flatMap((buyer, k) =>
          buyer.offers.map(([g, q, p], slot) => ({
            k,
            slot,
            g,
            q,
            rate: buyer.tariffs[i],
            net: (p * (100 - buyer.tariffs[i])) / 100,
          })),
        )
        .filter(
          (d) =>
            d.k !== i &&
            d.q &&
            d.rate <= 10 &&
            d.q <= n.goods[d.g] &&
            d.net >= s.prices[d.g] - 5 &&
            !taken.has(d.k + ':' + d.slot),
        )
      const best = deals.sort((a, b) => b.net - a.net)[0]
      if (best) {
        taken.add(best.k + ':' + best.slot)
        action('fill', best.k, best.slot, best.rate)
      } else if (trader && n.goods[resource] > 4) action('trade', resource, 0)
    } else {
      const defend =
        builder || (!trader && s.round === 2) || (s.round === (s.total ?? 3) && n.pop <= 65)
      const goal =
        beat === 3
          ? defend
            ? target
            : 3
          : beat === 4
            ? 0
            : beat === 6
              ? 3
              : target
      const level = [-1, 1, 2, 0][goal]
      if (goal === 0 ? n.pop >= 150 : [n.tech, n.green, n.shield][level] >= 3)
        continue
      const need = (goal ? 4 : 2) - n.goods[goal]
      const bidLimit = goal === 1 ? 160 : goal === 3 ? 100 : Infinity
      if (need > 0 && quotes[goal] + 5 * (need - 1) > bidLimit) continue
      const cost = Array.from({ length: Math.max(0, need) }, (_, x) =>
        Math.min(200, quotes[goal] + 5 * x),
      ).reduce((a, b) => a + b, 0)
      if (cost > n.cash - (trader ? 30 : builder ? 0 : 300)) continue
      quotes[goal] = Math.min(200, quotes[goal] + 5 * Math.max(0, need))
      for (let x = 0; x < need; x++) action('trade', goal, 1)
      if (goal) action('upgrade', level)
      else action('feed')
    }
  }
  return orders
}
export function instructions(s, beat, seed, { ix, pdas, host }) {
  const owner = host.publicKey
  return plan(s, beat, seed).map(([i, name, ...args]) => {
    const accounts = { owner, nation: pdas[i] }
    if (name === 'fill')
      return ix(
        name,
        { owner, seller: pdas[i], buyer: pdas[args[0]] },
        args.slice(1),
      )
    if (name === 'offer') args = [args[0], args[1], 0, 0, 0, args[2], 0, 0, 0]
    return ix(name, accounts, args)
  })
}
