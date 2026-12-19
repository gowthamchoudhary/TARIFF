use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
use ephemeral_rollups_sdk::{
    anchor::{vrf, vrf_callback},
    vrf::{
        consts::{program_identity_pubkey, DEFAULT_EPHEMERAL_QUEUE},
        instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
        types::SerializableAccountMeta,
    },
};
pub mod rules;
use rules::*;
declare_id!("U277dpLfpudKVzniMYiGza15yfSnZAEsUmTV1HoKTCy");

#[account]
pub struct Game {
    pub host: Pubkey,
    pub round: u8,
    pub phase: u8,
    pub trade_end: i64,
    pub results_end: i64,
    pub draw: Draw,
    pub pairs: [[u8; 8]; 2],
    pub scores: [u64; 8],
    pub winner: u8,
    pub trade_seconds: u16,
    pub result_seconds: u16,
    pub damage: [u16; 8],
    // Previously reserved bytes. Zero total identifies a legacy Normal game.
    pub total: u8,
    pub difficulty: u8,
}
#[account]
pub struct Market {
    pub game: Pubkey,
    pub prices: [u16; 4],
}
#[account]
pub struct Nation {
    pub game: Pubkey,
    pub owner: Pubkey,
    pub id: u8,
    pub state: State,
    pub alias: String,
    pub session: Pubkey,
    pub expires: i64,
}

impl Nation {
    fn actor(&self, key: Pubkey, now: i64, host: Pubkey) -> Result<()> {
        if self.owner == Pubkey::default() {
            require!(
                key == host && host != Pubkey::default(),
                Fault::Unauthorized
            );
            return Ok(());
        }
        self.authorize(key, now)
    }
    fn authorize(&self, key: Pubkey, now: i64) -> Result<()> {
        require!(
            self.owner != Pubkey::default()
                && (key == self.owner
                    || (key == self.session && key != Pubkey::default() && now < self.expires)),
            Fault::Unauthorized
        );
        Ok(())
    }
    fn grant(&mut self, session: Pubkey, now: i64) {
        self.session = session;
        self.expires = if session == Pubkey::default() {
            0
        } else {
            now + 3600
        };
    }
}
impl Game {
    fn mode(&self) -> (u8, u8) {
        if self.total == 0 {
            (3, 1)
        } else {
            (self.total, self.difficulty)
        }
    }
    fn trading(&self, now: i64) -> Result<()> {
        require!(self.phase == 1 && now < self.trade_end, Fault::Expired);
        Ok(())
    }
}
#[ephemeral]
#[program]
pub mod tarrrif {
    use super::*;
    pub fn create(ctx: Context<Create>) -> Result<()> {
        ctx.accounts.game.pairs = [[NONE; 8]; 2];
        ctx.accounts.game.trade_seconds = 120;
        ctx.accounts.game.result_seconds = 60;
        ctx.accounts.game.winner = NONE;
        ctx.accounts.game.host = ctx.accounts.host.key();
        ctx.accounts.market.game = ctx.accounts.game.key();
        ctx.accounts.market.prices = [50; 4];
        Ok(())
    }
    pub fn join(ctx: Context<Join>, id: u8, alias: String, bot: bool) -> Result<()> {
        require!(
            id < 8 && ctx.accounts.game.phase == 0 && !alias.trim().is_empty() && alias.len() <= 32,
            Fault::Invalid
        );
        let n = &mut ctx.accounts.nation;
        n.game = ctx.accounts.game.key();
        n.id = id;
        n.alias = alias;
        n.owner = if bot {
            Pubkey::default()
        } else {
            ctx.accounts.player.key()
        };
        n.state = State::new();
        Ok(())
    }
    pub fn delegate(ctx: Context<DelegateInput>, id: u8) -> Result<()> {
        let host = ctx.accounts.host.key();
        let validator = ctx.remaining_accounts.first().ok_or(Fault::Invalid)?.key();
        ctx.accounts.delegate_pda(
            &ctx.accounts.payer,
            &[host.as_ref(), &[id]],
            DelegateConfig {
                validator: Some(validator),
                ..Default::default()
            },
        )?;
        Ok(())
    }
    pub fn claim(ctx: Context<Claim>, id: u8, alias: String, session: Pubkey) -> Result<()> {
        let a = ctx.accounts;
        require!(
            a.game.phase == 0 && id < 8 && !alias.trim().is_empty() && alias.len() <= 32,
            Fault::Invalid
        );
        let key = a.player.key();
        let rows = [
            &mut a.n0, &mut a.n1, &mut a.n2, &mut a.n3, &mut a.n4, &mut a.n5, &mut a.n6, &mut a.n7,
        ];
        require!(!rows.iter().any(|n| n.owner == key), Fault::Unauthorized);
        let n = &mut *rows[id as usize];
        require!(n.owner == Pubkey::default(), Fault::Unauthorized);
        n.owner = key;
        n.alias = alias;
        n.grant(session, Clock::get()?.unix_timestamp);
        Ok(())
    }
    pub fn session(ctx: Context<Session>, key: Pubkey) -> Result<()> {
        ctx.accounts.nation.grant(key, Clock::get()?.unix_timestamp);
        Ok(())
    }
    pub fn select_mode(ctx: Context<Configure>, total: u8, difficulty: u8) -> Result<()> {
        let g = &mut ctx.accounts.game;
        require!(
            g.phase == 0 && g.total == 0 && valid_mode(total, difficulty),
            Fault::Invalid
        );
        g.total = total;
        g.difficulty = difficulty;
        Ok(())
    }
    pub fn configure(ctx: Context<Configure>, trade: u16, results: u16) -> Result<()> {
        let g = &mut ctx.accounts.game;
        require!(
            g.phase == 0 && trade > 0 && results > 0 && trade <= 1800 && results <= 600,
            Fault::Invalid
        );
        g.trade_seconds = trade;
        g.result_seconds = results;
        Ok(())
    }
    pub fn announce(ctx: Context<Announce>) -> Result<()> {
        ctx.accounts.directory.host = ctx.accounts.host.key();
        Ok(())
    }
    pub fn start(ctx: Context<Round>) -> Result<()> {
        let a = ctx.accounts;
        let now = Clock::get()?.unix_timestamp;
        let g = &a.game;
        let total = g.mode().0;
        let next = advance(g.phase, g.round, g.results_end, now, total)?;
        if has_war(next, total) {
            let live = a.rows().map(|n| n.pop > 0);
            let pairs = a.game.draw.opponents(next, live)?;
            let slot = ((next - 2) % 2) as usize;
            // Only start can write a slot, once per round after the prior strike.
            a.game.pairs[slot] = pairs;
            a.game.draw = Draw::default();
            msg!("War pairs by seat {:?}", pairs);
        }
        a.game.round = next;
        a.game.phase = 1;
        a.game.damage = [0; 8];
        a.game.trade_end = now + i64::from(a.game.trade_seconds);
        a.game.results_end = a.game.trade_end + i64::from(a.game.result_seconds);
        for (i, n) in a.rows().into_iter().enumerate() {
            n.produce(i)?
        }
        msg!("Round {} of {}", next, total);
        Ok(())
    }
    pub fn request_pairs(ctx: Context<RequestPairs>) -> Result<()> {
        let g = &mut ctx.accounts.game;
        let (round, phase) = (g.round, g.phase);
        let total = g.mode().0;
        require!(round < total && has_war(round + 1, total), Fault::Invalid);
        g.draw.request(round, phase)?;
        let target = g.draw.pending;
        let mut seed = g.key().to_bytes();
        seed[31] ^= target;
        const SIGNER: Pubkey = program_identity_pubkey(&crate::ID);
        let params = RequestRandomnessParams {
            payer: ctx.accounts.payer.key(),
            oracle_queue: ctx.accounts.oracle_queue.key(),
            callback_program_id: crate::ID,
            callback_discriminator: instruction::ReceivePairs::DISCRIMINATOR.to_vec(),
            caller_seed: seed,
            accounts_metas: Some(vec![SerializableAccountMeta {
                pubkey: g.key(),
                is_signer: false,
                is_writable: true,
            }]),
            callback_args: Some(vec![target]),
            ..Default::default()
        };
        let ix = create_request_randomness_ix_const(params, SIGNER);
        ctx.accounts
            .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;
        msg!("Requested war draw for round {}", target);
        Ok(())
    }
    pub fn receive_pairs(
        ctx: Context<ReceivePairs>,
        randomness: [u8; 32],
        target: u8,
    ) -> Result<()> {
        let g = &mut ctx.accounts.game;
        let (round, phase) = (g.round, g.phase);
        g.draw.fulfill(round, phase, target, randomness)?;
        msg!("VRF ready for round {}", target);
        Ok(())
    }
    pub fn trade(ctx: Context<Play>, good: u8, buy: bool) -> Result<()> {
        ctx.accounts.check()?;
        ctx.accounts
            .nation
            .state
            .trade(&mut ctx.accounts.market.prices, good as usize, buy)?;
        Ok(())
    }
    pub fn offer(ctx: Context<Play>, good: u8, qty: u32, price: u32) -> Result<()> {
        ctx.accounts.check()?;
        ctx.accounts.nation.state.post(Offer { good, qty, price })?;
        Ok(())
    }
    pub fn tariff(ctx: Context<Play>, rival: u8, rate: u8) -> Result<()> {
        ctx.accounts.check()?;
        let n = &mut ctx.accounts.nation;
        let id = n.id;
        n.state.tariff(id, rival, rate)?;
        Ok(())
    }
    pub fn fill(ctx: Context<Fill>, slot: u8, max_tariff: u8) -> Result<()> {
        let a = ctx.accounts;
        a.game.trading(Clock::get()?.unix_timestamp)?;
        a.seller
            .actor(a.owner.key(), Clock::get()?.unix_timestamp, a.game.host)?;
        let id = a.seller.id as usize;
        a.buyer
            .state
            .fill(&mut a.seller.state, id, slot as usize, max_tariff)?;
        Ok(())
    }
    pub fn feed(ctx: Context<Play>) -> Result<()> {
        ctx.accounts.check()?;
        ctx.accounts.nation.state.feed()?;
        Ok(())
    }
    pub fn upgrade(ctx: Context<Play>, level: u8) -> Result<()> {
        ctx.accounts.check()?;
        ctx.accounts.nation.state.upgrade(level as usize)?;
        Ok(())
    }
    pub fn strike(ctx: Context<Round>) -> Result<()> {
        let a = ctx.accounts;
        require!(
            a.game.phase == 1 && Clock::get()?.unix_timestamp >= a.game.trade_end,
            Fault::Expired
        );
        let r = a.game.round;
        let (total, difficulty) = a.game.mode();
        let pairs = if !has_war(r, total) {
            [NONE; 8]
        } else {
            a.game.pairs[((r - 2) % 2) as usize]
        };
        let before = a.rows().map(|s| s.pop);
        let alive = mode_strike(&mut a.rows(), r, pairs, total, difficulty)?;
        let after = a.rows().map(|s| s.pop);
        a.game.damage = std::array::from_fn(|i| before[i].saturating_sub(after[i]));
        a.game.phase = 2;
        if alive <= 1 {
            a.finish_match()
        }
        Ok(())
    }
    pub fn finish(ctx: Context<Round>) -> Result<()> {
        let a = ctx.accounts;
        require!(
            a.game.phase == 2
                && a.game.round == a.game.mode().0
                && Clock::get()?.unix_timestamp >= a.game.results_end,
            Fault::Expired
        );
        a.finish_match();
        Ok(())
    }
    pub fn settle(ctx: Context<Settle>, id: u8) -> Result<()> {
        require!(id <= 9, Fault::Invalid);
        MagicIntentBundleBuilder::new(
            ctx.accounts.host.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[ctx.accounts.pda.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
}
#[derive(Accounts)]
pub struct Create<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub host: Signer<'info>,
    #[account(init,payer=payer,space=224,seeds=[host.key().as_ref(),&[8u8]],bump)]
    pub game: Account<'info, Game>,
    #[account(init,payer=payer,space=48,seeds=[host.key().as_ref(),&[9u8]],bump)]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(id:u8)]
pub struct Join<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub host: Signer<'info>,
    pub player: Signer<'info>,
    #[account(has_one=host)]
    pub game: Account<'info, Game>,
    #[account(init,payer=payer,space=232,seeds=[host.key().as_ref(),&[id]],bump)]
    pub nation: Account<'info, Nation>,
    pub system_program: Program<'info, System>,
}
#[delegate]
#[derive(Accounts)]
#[instruction(id:u8)]
pub struct DelegateInput<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub host: Signer<'info>,
    /// CHECK: PDA bound to signing match host and slot.
    #[account(mut,del,seeds=[host.key().as_ref(),&[id]],bump)]
    pub pda: UncheckedAccount<'info>,
}
#[derive(Accounts)]
pub struct Play<'info> {
    pub owner: Signer<'info>,
    pub game: Account<'info, Game>,
    #[account(mut,has_one=game)]
    pub market: Account<'info, Market>,
    #[account(mut,has_one=game)]
    pub nation: Account<'info, Nation>,
}
impl Play<'_> {
    fn check(&self) -> Result<()> {
        self.game.trading(Clock::get()?.unix_timestamp)?;
        self.nation.actor(
            self.owner.key(),
            Clock::get()?.unix_timestamp,
            self.game.host,
        )?;
        require!(self.nation.state.pop > 0, Fault::Invalid);
        Ok(())
    }
}
#[derive(Accounts)]
pub struct Fill<'info> {
    pub owner: Signer<'info>,
    pub game: Account<'info, Game>,
    #[account(mut,has_one=game)]
    pub seller: Account<'info, Nation>,
    #[account(mut,has_one=game,constraint=buyer.id!=seller.id && (buyer.owner==Pubkey::default() || buyer.owner!=seller.owner))]
    pub buyer: Account<'info, Nation>,
}
#[derive(Accounts)]
pub struct Round<'info> {
    #[account(has_one=game)]
    pub market: Account<'info, Market>,
    pub host: Signer<'info>,
    #[account(mut,has_one=host)]
    pub game: Account<'info, Game>,
    #[account(mut,has_one=game,constraint=n0.id==0)]
    pub n0: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n1.id==1)]
    pub n1: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n2.id==2)]
    pub n2: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n3.id==3)]
    pub n3: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n4.id==4)]
    pub n4: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n5.id==5)]
    pub n5: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n6.id==6)]
    pub n6: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n7.id==7)]
    pub n7: Box<Account<'info, Nation>>,
}
impl Round<'_> {
    fn finish_match(&mut self) {
        let prices = self.market.prices;
        let (scores, winner) = standings(&self.rows(), prices);
        self.game.scores = scores;
        self.game.winner = winner;
        self.game.phase = 3;
        msg!("Winner seat {} scores {:?}", winner, scores);
    }
    fn rows(&mut self) -> [&mut State; 8] {
        [
            &mut self.n0.state,
            &mut self.n1.state,
            &mut self.n2.state,
            &mut self.n3.state,
            &mut self.n4.state,
            &mut self.n5.state,
            &mut self.n6.state,
            &mut self.n7.state,
        ]
    }
}
#[commit]
#[derive(Accounts)]
#[instruction(id:u8)]
pub struct Settle<'info> {
    #[account(mut)]
    pub host: Signer<'info>,
    /// CHECK: Only the match host can commit this match's own accounts.
    #[account(mut,seeds=[host.key().as_ref(),&[id]],bump,owner=crate::ID)]
    pub pda: UncheckedAccount<'info>,
}
#[vrf]
#[derive(Accounts)]
pub struct RequestPairs<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub host: Signer<'info>,
    #[account(mut,has_one=host)]
    pub game: Account<'info, Game>,
    /// CHECK: Only the SDK's ephemeral oracle queue is allowed.
    #[account(mut,address=DEFAULT_EPHEMERAL_QUEUE)]
    pub oracle_queue: UncheckedAccount<'info>,
}
#[vrf_callback]
#[derive(Accounts)]
pub struct ReceivePairs<'info> {
    #[account(mut)]
    pub game: Account<'info, Game>,
}

#[derive(Accounts)]
pub struct Configure<'info> {
    pub host: Signer<'info>,
    #[account(mut,has_one=host)]
    pub game: Account<'info, Game>,
}
#[account]
pub struct Directory {
    pub host: Pubkey,
}
#[derive(Accounts)]
pub struct Announce<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub host: Signer<'info>,
    #[account(init_if_needed,payer=payer,space=40,seeds=[b"lobby",payer.key().as_ref()],bump)]
    pub directory: Account<'info, Directory>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Session<'info> {
    pub owner: Signer<'info>,
    #[account(mut,has_one=owner)]
    pub nation: Account<'info, Nation>,
}
#[derive(Accounts)]
pub struct Claim<'info> {
    pub player: Signer<'info>,
    pub game: Account<'info, Game>,
    #[account(mut,has_one=game,constraint=n0.id==0)]
    pub n0: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n1.id==1)]
    pub n1: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n2.id==2)]
    pub n2: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n3.id==3)]
    pub n3: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n4.id==4)]
    pub n4: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n5.id==5)]
    pub n5: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n6.id==6)]
    pub n6: Box<Account<'info, Nation>>,
    #[account(mut,has_one=game,constraint=n7.id==7)]
    pub n7: Box<Account<'info, Nation>>,
}

#[cfg(test)]
mod sessions {
    use super::*;
    #[test]
    fn scoped_revocable_session() {
        let owner = Pubkey::new_unique();
        let session = Pubkey::new_unique();
        let mut n = Nation {
            game: Pubkey::new_unique(),
            owner,
            id: 0,
            state: State::new(),
            alias: "India".into(),
            session: Pubkey::default(),
            expires: 0,
        };
        assert!(n.authorize(session, 10).is_err());
        n.grant(session, 10);
        assert!(n.authorize(session, 3609).is_ok());
        assert!(n.authorize(session, 3610).is_err());
        assert!(n.authorize(Pubkey::new_unique(), 20).is_err());
        n.grant(Pubkey::default(), 50);
        assert!(n.authorize(session, 51).is_err());
        assert!(n.authorize(owner, 9999).is_ok());
        let host = Pubkey::new_unique();
        assert!(n.actor(host, 10, host).is_err());
        n.owner = Pubkey::default();
        assert!(n.actor(host, 10, host).is_ok());
        assert!(n.actor(owner, 10, host).is_err());
    }
}
