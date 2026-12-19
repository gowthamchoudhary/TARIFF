#[cfg(not(standalone))]
use anchor_lang::prelude::*;
type Check = std::result::Result<(), Fault>;
#[cfg_attr(not(standalone), anchor_lang::error_code)]
#[cfg_attr(standalone, derive(Debug, PartialEq))]
pub enum Fault {
    Invalid,
    Insufficient,
    Limit,
    TariffChanged,
    Expired,
    Unauthorized,
}

#[cfg_attr(not(standalone), derive(AnchorSerialize, AnchorDeserialize))]
#[derive(Clone, Copy, Default)]
pub struct State {
    pub tariffs: [u8; 8],
    pub offers: [Offer; 3],
    pub cash: u64,
    pub goods: [u32; 4],
    pub pop: u16,
    pub levels: [u8; 3],
}
pub const NATIONS: [&str; 8] = [
    "India",
    "Brazil",
    "USA",
    "Saudi Arabia",
    "China",
    "Australia",
    "Taiwan",
    "Japan",
];
impl State {
    pub fn new() -> Self {
        Self {
            cash: 1000,
            pop: 100,
            ..Self::default()
        }
    }
    pub fn produce(&mut self, id: usize) -> Check {
        if id >= NATIONS.len() {
            return Err(Fault::Invalid);
        }
        self.goods[id / 2] += u32::from(self.pop) / 10;
        Ok(())
    }
}
#[test]
fn nations() {
    for id in 0..8 {
        let mut s = State::new();
        assert_eq!((s.cash, s.pop, s.levels), (1000, 100, [0; 3]));
        s.produce(id).unwrap();
        assert_eq!(s.goods[id / 2], 10);
        assert_eq!(s.goods.iter().sum::<u32>(), 10);
    }
}
#[test]
fn floor_production() {
    let mut s = State::new();
    s.pop = 89;
    s.produce(2).unwrap();
    s.pop = 0;
    s.produce(2).unwrap();
    assert_eq!(s.goods, [0, 8, 0, 0]);
}
impl State {
    pub fn trade(&mut self, prices: &mut [u16; 4], g: usize, buy: bool) -> Check {
        if g >= 4 || self.pop == 0 {
            return Err(Fault::Invalid);
        }
        let p = &mut prices[g];
        if buy {
            if self.cash < *p as u64 {
                return Err(Fault::Insufficient);
            }
            self.cash -= *p as u64;
            self.goods[g] += 1;
            *p = (*p + 5).min(200);
        } else {
            if self.goods[g] == 0 {
                return Err(Fault::Insufficient);
            }
            *p = (*p - 5).max(10);
            self.goods[g] -= 1;
            self.cash += *p as u64;
        }
        Ok(())
    }
}
#[test]
fn market() {
    let mut s = State::new();
    let mut p = [50; 4];
    s.trade(&mut p, 1, true).unwrap();
    assert_eq!((s.cash, p[1]), (950, 55));
    s.trade(&mut p, 1, false).unwrap();
    assert_eq!((s.cash, p[1]), (1000, 50));
    assert!(s.trade(&mut p, 1, false).is_err());
}
#[test]
fn bounds() {
    let mut s = State::new();
    let mut p = [200, 10, 50, 50];
    s.trade(&mut p, 0, true).unwrap();
    s.goods[1] = 1;
    s.trade(&mut p, 1, false).unwrap();
    assert_eq!((p, s.cash), ([200, 10, 50, 50], 810));
    s.cash = 0;
    assert!(s.trade(&mut p, 2, true).is_err());
    assert_eq!(p[2], 50);
}
#[cfg_attr(not(standalone), derive(AnchorSerialize, AnchorDeserialize))]
#[derive(Clone, Copy, Default)]
pub struct Offer {
    pub good: u8,
    pub qty: u32,
    pub price: u32,
}
impl Offer {
    fn total(self) -> u64 {
        self.qty as u64 * self.price as u64
    }
}
impl State {
    pub fn tariff(&mut self, me: u8, rival: u8, rate: u8) -> Check {
        if rival >= 8 || me == rival || !matches!(rate, 0 | 10 | 25) {
            return Err(Fault::Invalid);
        }
        self.tariffs[rival as usize] = rate;
        Ok(())
    }
    pub fn post(&mut self, o: Offer) -> Check {
        if o.good >= 4 || o.total() == 0 {
            return Err(Fault::Invalid);
        }
        let slot = self
            .offers
            .iter_mut()
            .find(|x| x.qty == 0)
            .ok_or(Fault::Limit)?;
        self.cash = self
            .cash
            .checked_sub(o.total())
            .ok_or(Fault::Insufficient)?;
        *slot = o;
        Ok(())
    }
    pub fn fill(&mut self, seller: &mut Self, id: usize, slot: usize, max_tariff: u8) -> Check {
        let rate = *self.tariffs.get(id).ok_or(Fault::Invalid)?;
        if rate > max_tariff {
            return Err(Fault::TariffChanged);
        }
        let o = self.offers.get_mut(slot).ok_or(Fault::Invalid)?;
        if o.qty == 0 || self.pop == 0 || seller.pop == 0 {
            return Err(Fault::Invalid);
        }
        let g = o.good as usize;
        let tax = o.total() * rate as u64 / 100;
        seller.goods[g] = seller.goods[g]
            .checked_sub(o.qty)
            .ok_or(Fault::Insufficient)?;
        self.goods[g] += o.qty;
        self.cash += tax;
        seller.cash += o.total() - tax;
        *o = Offer::default();
        Ok(())
    }
    pub fn refund(&mut self) {
        for o in &mut self.offers {
            self.cash += o.total();
            *o = Offer::default()
        }
    }
}
#[cfg(test)]
const DEAL: Offer = Offer {
    good: 1,
    qty: 2,
    price: 50,
};
#[test]
fn escrow() {
    let mut s = State::new();
    for _ in 0..3 {
        s.post(DEAL).unwrap()
    }
    assert_eq!(s.cash, 700);
    assert!(s.post(DEAL).is_err());
    s.refund();
    s.refund();
    assert_eq!(s.cash, 1000);
    assert!(s.post(Offer { price: 501, ..DEAL }).is_err());
}
#[test]
fn protected_fill() {
    let (mut a, mut b) = (State::new(), State::new());
    a.post(DEAL).unwrap();
    assert!(a.tariff(0, 0, 10).is_err());
    assert!(a.tariff(0, 2, 15).is_err());
    a.tariff(0, 2, 25).unwrap();
    assert!(a.fill(&mut b, 2, 0, 25).is_err());
    b.produce(2).unwrap();
    assert!(matches!(
        a.fill(&mut b, 2, 0, 10),
        Err(Fault::TariffChanged)
    ));
    assert_eq!((b.goods[1], a.cash), (10, 900));
    a.fill(&mut b, 2, 0, 25).unwrap();
    a.refund();
    assert_eq!((a.cash, b.cash, a.goods[1], b.goods[1]), (925, 1075, 2, 8));
    assert!(a.fill(&mut b, 2, 0, 25).is_err());
}
impl State {
    pub fn feed(&mut self) -> Check {
        if self.pop == 0 || self.pop >= 150 {
            return Err(Fault::Limit);
        }
        self.goods[0] = self.goods[0].checked_sub(2).ok_or(Fault::Insufficient)?;
        self.pop = (self.pop + 10).min(150);
        Ok(())
    }
    // Levels in Tech, Green, Shield order.
    pub fn upgrade(&mut self, level: usize) -> Check {
        let g = *[3, 1, 2].get(level).ok_or(Fault::Invalid)?;
        if self.pop == 0 || self.levels[level] >= 3 {
            return Err(Fault::Limit);
        }
        self.goods[g] = self.goods[g].checked_sub(4).ok_or(Fault::Insufficient)?;
        self.levels[level] += 1;
        Ok(())
    }
    pub fn score(&self, prices: [u16; 4]) -> u64 {
        self.cash
            + self
                .goods
                .iter()
                .zip(prices)
                .map(|(&q, p)| liquidation(q, p))
                .sum::<u64>()
            + 350 * self.levels[0] as u64
            + 5 * self.pop as u64
    }
}
pub fn climate(rows: &mut [&mut State; 8], base: u16) -> usize {
    for s in rows.iter_mut() {
        s.refund();
        let damage = base.saturating_sub(s.levels[1] as u16 * s.pop / 10);
        s.pop = s.pop.saturating_sub(damage);
    }
    redistribute(rows)
}
pub fn redistribute(rows: &mut [&mut State; 8]) -> usize {
    let mut loot = [0u32; 4];
    let mut alive = 0;
    for s in rows.iter_mut() {
        if s.pop == 0 {
            for (l, q) in loot.iter_mut().zip(&mut s.goods) {
                *l += *q;
                *q = 0
            }
        } else {
            alive += 1
        }
    }
    if alive > 0 {
        for s in rows.iter_mut().filter(|s| s.pop > 0) {
            for (q, l) in s.goods.iter_mut().zip(loot) {
                *q += l / alive as u32
            }
        }
    }
    alive
}
#[test]
fn feeding() {
    let mut s = State::new();
    assert!(s.feed().is_err());
    s.goods[0] = 12;
    for _ in 0..5 {
        s.feed().unwrap()
    }
    assert_eq!(s.pop, 150);
    assert!(s.feed().is_err());
    assert_eq!(s.goods[0], 2)
}
#[test]
fn upgrades() {
    let mut s = State::new();
    s.goods = [0, 12, 12, 12];
    for i in 0..3 {
        for _ in 0..3 {
            s.upgrade(i).unwrap()
        }
        assert!(s.upgrade(i).is_err())
    }
    assert_eq!(s.score([50; 4]), 2550);
    assert_eq!(s.goods, [0; 4])
}
#[test]
fn strike() {
    let mut a = [State::new(); 8];
    a[0].pop = 10;
    a[0].goods = [14; 4];
    a[1].levels[1] = 1;
    a[2].levels[1] = 3;
    a[3].post(DEAL).unwrap();
    assert_eq!(climate(&mut a.each_mut(), 20), 7);
    assert_eq!(a.map(|s| s.pop), [0, 90, 100, 80, 80, 80, 80, 80]);
    assert_eq!(a[0].goods, [0; 4]);
    assert!(a[0].feed().is_err());
    assert_eq!(a[3].cash, 1000);
    assert!(a[1..].iter().all(|s| s.goods == [2; 4]));
}

// Sell at the post-decrement price, then pay the floor for all remaining units.
pub fn liquidation(q: u32, p: u16) -> u64 {
    let n = (q as u64).min(p.saturating_sub(10) as u64 / 5);
    n * p as u64 - 5 * n * (n + 1) / 2 + (q as u64 - n) * 10
}
#[test]
fn buying_never_beats_cost() {
    for start in (10..=200).step_by(5) {
        for held in [0, 1, 10, 45] {
            let mut s = State::new();
            s.cash = 100_000;
            s.goods[0] = held;
            let mut prices = [start; 4];
            let before = s.score(prices);
            for qty in 1..=80 {
                s.trade(&mut prices, 0, true).unwrap();
                assert!(liquidation(qty, prices[0]) <= 100_000 - s.cash);
                assert!(s.score(prices) <= before);
                let mut sold = s;
                let mut p = prices;
                for _ in 0..held + qty {
                    sold.trade(&mut p, 0, false).unwrap()
                }
                assert_eq!(sold.cash - s.cash, liquidation(held + qty, prices[0]));
            }
        }
    }
    assert_eq!(liquidation(3, 15), 30);
}

pub const NONE: u8 = 255;
/// Opponent by seat. Skip a missing partner, including a round-three climate casualty.
pub fn war(rows: &mut [&mut State; 8], pairs: [u8; 8], base: u16) -> Check {
    for (i, &j) in pairs.iter().enumerate() {
        if j != NONE && (j >= 8 || j as usize == i || pairs[j as usize] != i as u8) {
            return Err(Fault::Invalid);
        }
    }
    for (i, &j) in pairs.iter().enumerate() {
        if j == NONE || j as usize <= i {
            continue;
        }
        let (left, right) = rows.split_at_mut(j as usize);
        let (a, b) = (&mut *left[i], &mut *right[0]);
        if a.pop == 0 || b.pop == 0 {
            continue;
        }
        let power = |s: &State| s.pop * s.levels[2] as u16;
        if power(a) == power(b) {
            for n in [a, b] {
                n.pop = n.pop.saturating_sub(base / 2)
            }
        } else {
            let (w, l) = if power(a) > power(b) { (a, b) } else { (b, a) };
            l.pop = l.pop.saturating_sub(base.saturating_sub(power(l) / 10));
            for (g, t) in l.goods.iter_mut().zip(&mut w.goods) {
                let lost = *g / 5;
                *g -= lost;
                *t += lost;
            }
        }
    }
    Ok(())
}
#[test]
fn shield_power_and_loot() {
    let mut a = [State::new(); 8];
    a[0].levels[2] = 2;
    a[0].pop = 45;
    a[1].levels[2] = 1;
    a[0].goods = [4, 5, 19, 21];
    war(
        &mut a.each_mut(),
        [1, 0, NONE, NONE, NONE, NONE, NONE, NONE],
        30,
    )
    .unwrap();
    assert_eq!((a[0].pop, a[1].pop), (24, 100));
    assert_eq!(a[0].goods, [4, 4, 16, 17]);
    assert_eq!(a[1].goods, [0, 1, 3, 4]);
}
#[test]
fn tie_bye_and_missing_opponent() {
    let mut a = [State::new(); 8];
    a[2].pop = 0;
    a[0].goods[1] = 20;
    war(&mut a.each_mut(), [1, 0, 3, 2, NONE, NONE, NONE, NONE], 35).unwrap();
    assert_eq!(a.map(|n| n.pop), [83, 83, 0, 100, 100, 100, 100, 100]);
    assert_eq!(a[0].goods[1], 20);
    assert!(war(&mut a.each_mut(), [0; 8], 30).is_err());
}

/// A request transitions from empty to pending to ready exactly once per intermission.
#[cfg_attr(not(standalone), derive(AnchorSerialize, AnchorDeserialize))]
#[derive(Default, Copy, Clone)]
pub struct Draw {
    pub pending: u8,
    pub ready: bool,
    pub seed: [u8; 32],
}
impl Draw {
    pub fn request(&mut self, round: u8, phase: u8) -> Check {
        if phase != 2 || !(1..=9).contains(&round) || self.pending != 0 {
            return Err(Fault::Invalid);
        }
        self.pending = round + 1;
        Ok(())
    }
    pub fn fulfill(&mut self, round: u8, phase: u8, target: u8, seed: [u8; 32]) -> Check {
        if phase != 2
            || self.ready
            || target != round + 1
            || self.pending != target
            || !(2..=10).contains(&target)
        {
            return Err(Fault::Invalid);
        }
        self.seed = seed;
        self.ready = true;
        Ok(())
    }
    pub fn opponents(&self, target: u8, live: [bool; 8]) -> std::result::Result<[u8; 8], Fault> {
        if !self.ready || self.pending != target {
            return Err(Fault::Invalid);
        }
        let mut seats = [0; 8];
        let mut n = 0;
        for (i, alive) in live.iter().enumerate() {
            if *alive {
                seats[n] = i as u8;
                n += 1
            }
        }
        // Fisher-Yates with one independent 32-bit VRF word per swap.
        for (k, i) in (1..n).rev().enumerate() {
            let word = u32::from_le_bytes(self.seed[4 * k..4 * k + 4].try_into().unwrap());
            seats.swap(i, ((word as u64 * (i + 1) as u64) >> 32) as usize);
        }
        let mut pairs = [NONE; 8];
        for p in seats[..n].chunks_exact(2) {
            pairs[p[0] as usize] = p[1];
            pairs[p[1] as usize] = p[0]
        }
        Ok(pairs)
    }
}
#[test]
fn scoped_draw_is_one_shot() {
    let mut d = Draw::default();
    assert!(d.request(1, 1).is_err());
    d.request(1, 2).unwrap();
    assert!(d.request(1, 2).is_err());
    assert!(d.fulfill(1, 2, 3, [1; 32]).is_err());
    assert!(d.opponents(2, [true; 8]).is_err());
    d.fulfill(1, 2, 2, [7; 32]).unwrap();
    assert!(d.fulfill(1, 2, 2, [8; 32]).is_err());
    assert!(d.request(1, 2).is_err());
    assert!(d.opponents(3, [true; 8]).is_err());
    for mask in 0u16..256 {
        let live = std::array::from_fn(|i| mask & (1 << i) != 0);
        let p = d.opponents(2, live).unwrap();
        assert_eq!(
            p.iter().filter(|&&i| i != NONE).count(),
            mask.count_ones() as usize / 2 * 2
        );
        for (i, &j) in p.iter().enumerate() {
            if j != NONE {
                assert!(live[i]);
                assert_ne!(i, j as usize);
                assert_eq!(p[j as usize], i as u8)
            }
        }
    }
}
pub fn next_round(phase: u8, round: u8, end: i64, now: i64) -> std::result::Result<u8, Fault> {
    advance(phase, round, end, now, 3)
}
pub fn valid_mode(total: u8, difficulty: u8) -> bool {
    matches!(total, 3 | 5 | 10) && difficulty <= 2
}
pub fn has_war(r: u8, total: u8) -> bool {
    r == total || r % 2 == 0
}
pub fn advance(
    phase: u8,
    round: u8,
    end: i64,
    now: i64,
    total: u8,
) -> std::result::Result<u8, Fault> {
    match (phase, round) {
        (0, 0) => Ok(1),
        (2, 1..=9) if round < total && now >= end => Ok(round + 1),
        _ => Err(Fault::Expired),
    }
}
pub fn strike_round(
    rows: &mut [&mut State; 8],
    round: u8,
    pairs: [u8; 8],
) -> std::result::Result<usize, Fault> {
    mode_strike(rows, round, pairs, 3, 1)
}
pub fn mode_strike(
    rows: &mut [&mut State; 8],
    round: u8,
    pairs: [u8; 8],
    total: u8,
    difficulty: u8,
) -> std::result::Result<usize, Fault> {
    if !valid_mode(total, difficulty) || round == 0 || round > total {
        return Err(Fault::Invalid);
    }
    let extra = u16::from(difficulty) * 10;
    if !has_war(round, total) {
        return Ok(climate(rows, 10 + extra));
    }
    if round == total {
        let live = climate(rows, 40 + extra);
        if live <= 1 {
            return Ok(live);
        }
    } else {
        for n in rows.iter_mut() {
            n.refund()
        }
    }
    war(
        rows,
        pairs,
        if round == total {
            40 + extra
        } else {
            20 + extra
        },
    )?;
    Ok(redistribute(rows))
}
#[test]
fn modes_and_late_draws() {
    assert!(!valid_mode(4, 1) && !valid_mode(5, 3));
    for total in [3, 5, 10] {
        for diff in 0..=2 {
            for r in 1..=total {
                assert_eq!(
                    advance(if r == 1 { 0 } else { 2 }, r - 1, 1, 1, total).unwrap(),
                    r
                );
                let mut a = [State::new(); 8];
                let mut pairs = [NONE; 8];
                if has_war(r, total) {
                    let mut d = Draw::default();
                    d.request(r - 1, 2).unwrap();
                    d.fulfill(r - 1, 2, r, [7; 32]).unwrap();
                    pairs = d.opponents(r, [true; 8]).unwrap();
                }
                mode_strike(&mut a.each_mut(), r, pairs, total, diff).unwrap();
                let delta = u16::from(diff) * 10;
                assert_eq!(
                    a[0].pop,
                    100 - if r == total {
                        (40 + delta) * 3 / 2
                    } else if r % 2 == 0 {
                        (20 + delta) / 2
                    } else {
                        10 + delta
                    }
                );
            }
            assert!(advance(2, total, 1, 1, total).is_err());
        }
    }
}
#[test]
fn three_round_schedule() {
    assert_eq!(next_round(0, 0, 0, 0).unwrap(), 1);
    assert!(next_round(1, 1, 180, 181).is_err());
    assert!(next_round(2, 1, 180, 179).is_err());
    assert_eq!(next_round(2, 1, 180, 180).unwrap(), 2);
    assert_eq!(next_round(2, 2, 360, 360).unwrap(), 3);
    assert!(next_round(2, 3, 540, 540).is_err());
    let mut a = [State::new(); 8];
    let p = [1, 0, 3, 2, 5, 4, 7, 6];
    for (r, pop) in [(1, 80), (2, 65), (3, 0)] {
        a[0].post(DEAL).unwrap();
        strike_round(&mut a.each_mut(), r, p).unwrap();
        assert_eq!(a[0].pop, pop);
        assert_eq!(a[0].cash, 1000);
    }
}
#[test]
fn climate_before_war_no_repairing() {
    let mut a = [State::new(); 8];
    a[0].pop = 30;
    a[0].goods[0] = 14;
    strike_round(&mut a.each_mut(), 3, [1, 0, 3, 2, 5, 4, 7, 6]).unwrap();
    assert_eq!((a[0].pop, a[1].pop, a[2].pop), (0, 50, 25));
    assert_eq!(a[1].goods[0], 2);
}

/// Eliminated seats cannot win. Equal scores retain the lowest living seat index.
/// NONE represents simultaneous extinction.
pub fn standings(rows: &[&mut State; 8], prices: [u16; 4]) -> ([u64; 8], u8) {
    let mut scores = [0; 8];
    let mut winner = NONE;
    for (i, s) in rows.iter().enumerate() {
        if s.pop == 0 {
            continue;
        }
        scores[i] = s.score(prices);
        if winner == NONE || scores[i] > scores[winner as usize] {
            winner = i as u8
        }
    }
    (scores, winner)
}
#[test]
fn last_survivor_and_simultaneous_elimination() {
    let mut a = [State::new(); 8];
    for n in &mut a[..7] {
        n.pop = 1;
        n.goods = [10; 4]
    }
    a[0].cash = 5000;
    a[7].levels[2] = 1;
    for i in [0, 2, 4] {
        a[i].levels[2] = 1
    }
    assert_eq!(
        strike_round(&mut a.each_mut(), 2, [1, 0, 3, 2, 5, 4, 7, 6]).unwrap(),
        4
    );
    assert_eq!(climate(&mut a.each_mut(), 35), 1);
    assert_eq!(a[7].goods, [70; 4]);
    assert_eq!(standings(&a.each_mut(), [50; 4]).1, 7);
    assert_eq!(climate(&mut a.each_mut(), 100), 0);
    assert_eq!(standings(&a.each_mut(), [50; 4]).1, NONE);
}
#[test]
fn winner_uses_liquidation_not_spot() {
    let mut a = [State::new(); 8];
    a[1].goods[0] = 10;
    a[2].levels[0] = 1;
    a[2].cash = 900;
    let (scores, w) = standings(&a.each_mut(), [50; 4]);
    assert_eq!(scores[1], 1740);
    assert_eq!(scores[2], 1750);
    assert_eq!(w, 2);
    a[3] = a[2];
    assert_eq!(standings(&a.each_mut(), [50; 4]).1, 2);
}
