use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;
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
}

impl Game {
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
    pub fn start(ctx: Context<Round>) -> Result<()> {
        let a = ctx.accounts;
        require!(a.game.phase == 0, Fault::Invalid);
        let now = Clock::get()?.unix_timestamp;
        a.game.round = 1;
        a.game.phase = 1;
        a.game.trade_end = now + 120;
        a.game.results_end = now + 180;
        for (i, n) in a.rows().into_iter().enumerate() {
            n.produce(i)?;
        }
        msg!("Round 1: Climate 20");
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
        let alive = climate(&mut a.rows(), 20);
        a.game.phase = if alive <= 1 { 3 } else { 2 };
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
    #[account(init,payer=payer,space=64,seeds=[host.key().as_ref(),&[8u8]],bump)]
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
    #[account(init,payer=payer,space=192,seeds=[host.key().as_ref(),&[id]],bump)]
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
    #[account(mut,has_one=game,has_one=owner)]
    pub nation: Account<'info, Nation>,
}
impl Play<'_> {
    fn check(&self) -> Result<()> {
        self.game.trading(Clock::get()?.unix_timestamp)?;
        require!(self.nation.state.pop > 0, Fault::Invalid);
        Ok(())
    }
}
#[derive(Accounts)]
pub struct Fill<'info> {
    pub owner: Signer<'info>,
    pub game: Account<'info, Game>,
    #[account(mut,has_one=game,has_one=owner)]
    pub seller: Account<'info, Nation>,
    #[account(mut,has_one=game,constraint=buyer.id!=seller.id && buyer.owner!=owner.key())]
    pub buyer: Account<'info, Nation>,
}
#[derive(Accounts)]
pub struct Round<'info> {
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
