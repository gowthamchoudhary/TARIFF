#[path = "programs/tarrrif/src/rules.rs"]
mod rules;
use rules::*;
use std::io::{stdin, BufRead};
fn main() {
    let mut input = stdin().lock().lines();
    for seed in 0..10u8 {
        let mut ns = [State::new(); 8];
        let mut prices = [50; 4];
        for round in 1..=3 {
            for (i, n) in ns.iter_mut().enumerate() {
                n.produce(i).unwrap()
            }
            for _ in 0..8 {
                println!("{:?}", prices);
                for n in ns {
                    println!(
                        "{} {} {:?} {:?} {:?} {:?}",
                        n.cash,
                        n.pop,
                        n.goods,
                        n.levels,
                        n.tariffs,
                        n.offers.map(|o| [o.good as u32, o.qty, o.price])
                    );
                }
                let mut actor = 8;
                let mut old = ns[0];
                let mut market = prices;
                let mut failed = false;
                for order in input
                    .next()
                    .unwrap()
                    .unwrap()
                    .split(';')
                    .filter(|x| !x.is_empty())
                {
                    let v: Vec<usize> = order.split(',').map(|x| x.parse().unwrap()).collect();
                    let (i, a) = (v[0], &v[2..]);
                    if actor != i {
                        actor = i;
                        old = ns[i];
                        market = prices;
                        failed = false;
                    }
                    if failed {
                        continue;
                    }
                    let r = match v[1] {
                        0 => ns[i].trade(&mut prices, a[0], a[1] != 0),
                        1 => ns[i].tariff(i as u8, a[0] as u8, a[1] as u8),
                        2 => ns[i].post(Offer {
                            good: a[0] as u8,
                            qty: a[1] as u32,
                            price: a[2] as u32,
                        }),
                        3 => {
                            let mut seller = ns[i];
                            let result = ns[a[0]].fill(&mut seller, i, a[1], a[2] as u8);
                            ns[i] = seller;
                            result
                        }
                        4 => ns[i].feed(),
                        _ => ns[i].upgrade(a[0]),
                    };
                    if r.is_err() {
                        failed = true;
                        ns[i] = old;
                        prices = market;
                    }
                }
            }
            let pairs = if round == 1 {
                [NONE; 8]
            } else {
                let mut d = Draw::default();
                d.request(round - 1, 2).unwrap();
                d.fulfill(
                    round - 1,
                    2,
                    round,
                    std::array::from_fn(|x| {
                        seed.wrapping_mul(71)
                            .wrapping_add(round * 43)
                            .wrapping_add(x as u8 * 7)
                    }),
                )
                .unwrap();
                d.opponents(round, ns.map(|n| n.pop > 0)).unwrap()
            };
            strike_round(&mut ns.each_mut(), round, pairs).unwrap();
        }
        let (scores, w) = standings(&ns.each_mut(), prices);
        println!("{} {} {:?}", w, scores[w as usize], ns.map(|n| n.pop));
    }
}
