import { PublicKey, SystemProgram } from '@solana/web3.js'
import {
  TOKEN_2022_PROGRAM_ID as programId,
  ExtensionType,
  getMintLen,
  createInitializeMetadataPointerInstruction,
  createInitializeMint2Instruction,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  AuthorityType,
  getMint,
  getAccount,
} from '@solana/spl-token'
import {
  createInitializeInstruction,
  createUpdateAuthorityInstruction,
} from '@solana/spl-token-metadata'
const names = [
  'India',
  'Brazil',
  'USA',
  'Saudi Arabia',
  'China',
  'Australia',
  'Taiwan',
  'Japan',
]
export async function award({
  base,
  payer,
  game,
  pdas,
  send,
  programId: gameProgram,
}) {
  const rows = await base.getMultipleAccountsInfo(pdas)
  const data = rows[8].data,
    winner = data[172]
  if (data[41] !== 3) throw Error('Awaiting settled winner')
  if (winner === 255) return
  const nation = rows[winner].data
  if (!nation.subarray(8, 40).equals(game.toBuffer()) || nation[72] !== winner)
    throw Error('Wrong winner account')
  const owner = new PublicKey(nation.subarray(40, 72)),
    admin = payer.publicKey
  // A bot has no wallet. Hold its prize in the keeper treasury.
  const recipient = owner.equals(PublicKey.default) ? admin : owner
  const seed = game.toBase58().slice(0, 32)
  const mint = await PublicKey.createWithSeed(admin, seed, programId)
  const ata = getAssociatedTokenAddressSync(mint, recipient, true, programId)
  if (!(await base.getAccountInfo(mint))) {
    const space = getMintLen([ExtensionType.MetadataPointer])
    const lamports = await base.getMinimumBalanceForRentExemption(space + 512)
    const uri = 'https://tarrrif-devnet.vercel.app/trophy.json'
    await send(base, 'trophy', [
      SystemProgram.createAccountWithSeed({
        fromPubkey: admin,
        basePubkey: admin,
        newAccountPubkey: mint,
        seed,
        space,
        lamports,
        programId,
      }),
      createInitializeMetadataPointerInstruction(mint, null, mint, programId),
      createInitializeMint2Instruction(mint, 0, admin, null, programId),
      createInitializeInstruction({
        programId,
        metadata: mint,
        mint,
        mintAuthority: admin,
        updateAuthority: admin,
        name: 'TARRRIF ' + names[winner] + ' ' + seed.slice(0, 6),
        symbol: 'TRF',
        uri,
      }),
      createUpdateAuthorityInstruction({
        programId,
        metadata: mint,
        oldAuthority: admin,
        newAuthority: null,
      }),
      createAssociatedTokenAccountIdempotentInstruction(
        admin,
        ata,
        recipient,
        mint,
        programId,
      ),
      createMintToInstruction(mint, ata, admin, 1, [], programId),
      createSetAuthorityInstruction(
        mint,
        admin,
        AuthorityType.MintTokens,
        null,
        [],
        programId,
      ),
    ])
    const account = await getAccount(base, ata, 'confirmed', programId)
    if (account.amount !== 1n || !account.owner.equals(recipient))
      throw Error('Check trophy recipient')
  }
  const info = await getMint(base, mint, 'confirmed', programId)
  if (info.mintAuthority || info.decimals || info.supply !== 1n)
    throw Error('Unexpected trophy supply')
  console.log(
    'Verified trophy https://explorer.solana.com/address/' +
      mint +
      '?cluster=devnet',
  )
}
