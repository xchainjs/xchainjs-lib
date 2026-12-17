import { Asset, assetFromStringEx } from '@xchainjs/xchain-util'

import { ThorchainCache } from '../src/thorchain-cache'
import { ThorchainQuery } from '../src/thorchain-query'
import { ThornameDetails } from '../src/types'

const CURRENT_HEIGHT = 25_000_000
const EXPIRE_HEIGHT = 30_000_000
const TX_FEE = 2_000_000
const YEAR_SECONDS = 365 * 24 * 60 * 60

const AssetETH = assetFromStringEx('ETH.ETH') as Asset

const owned: ThornameDetails = {
  name: 'alice',
  owner: 'thor1owner',
  expireBlockHeight: EXPIRE_HEIGHT,
  preferredAsset: '',
  affiliateCollectorRune: '',
  aliases: [{ chain: 'THOR', address: 'thor1owner' }],
}
const unregistered: ThornameDetails = { ...owned, name: '', owner: '', expireBlockHeight: 0, aliases: [] }

const yearsFromNow = (years: number) => new Date(Date.now() + years * YEAR_SECONDS * 1000)

describe('estimateThorname', () => {
  const thorchainQuery = new ThorchainQuery(new ThorchainCache())

  const mockNode = (details: ThornameDetails) => {
    jest.spyOn(thorchainQuery, 'getThornameDetails').mockResolvedValue(details)
    jest
      .spyOn(thorchainQuery.thorchainCache.thornode, 'getLastBlock')
      .mockResolvedValue([{ chain: 'BTC', thorchain: CURRENT_HEIGHT, last_observed_in: 0, last_signed_out: 0 }])
    jest.spyOn(thorchainQuery.thorchainCache.thornode, 'getTcConstants').mockResolvedValue({
      TNSRegisterFee: '1000000000',
      TNSFeePerBlock: '20',
      NativeTransactionFee: `${TX_FEE}`,
    })
  }

  afterEach(() => jest.restoreAllMocks())

  // THORNode extends an existing name by the RUNE paid and rejects an update whose memo expiry is above the
  // current one: "cannot artificially inflate expire block height" (x/thorchain/handler_manage_thorname.go)
  it('leaves the expiry out of an update memo that extends the name, and charges for the added blocks', async () => {
    mockNode(owned)
    const quote = await thorchainQuery.estimateThorname({
      name: 'alice',
      chain: 'ETH',
      chainAddress: '0xabc',
      owner: 'thor1owner',
      expiry: yearsFromNow(2),
      isUpdate: true,
    })
    expect(quote.memo).toBe('~:alice:ETH:0xabc:thor1owner')
    expect(quote.value.baseAmount.gt(TX_FEE)).toBe(true)
  })

  it('leaves the expiry out of an update memo with a preferred asset', async () => {
    mockNode(owned)
    const quote = await thorchainQuery.estimateThorname({
      name: 'alice',
      chain: 'ETH',
      chainAddress: '0xabc',
      owner: 'thor1owner',
      preferredAsset: AssetETH,
      expiry: yearsFromNow(2),
      isUpdate: true,
    })
    expect(quote.memo).toBe('~:alice:ETH:0xabc:thor1owner:ETH.ETH')
  })

  it('charges only the transaction fee for an update that does not extend the name', async () => {
    mockNode(owned)
    const quote = await thorchainQuery.estimateThorname({
      name: 'alice',
      chain: 'ETH',
      chainAddress: '0xabc',
      owner: 'thor1owner',
      isUpdate: true,
    })
    expect(quote.memo).toBe('~:alice:ETH:0xabc:thor1owner')
    expect(quote.value.baseAmount.amount().toNumber()).toBe(TX_FEE)
  })

  it('keeps the expiry in a new registration memo', async () => {
    mockNode(unregistered)
    const quote = await thorchainQuery.estimateThorname({
      name: 'alice',
      chain: 'THOR',
      chainAddress: 'thor1owner',
      owner: 'thor1owner',
      expiry: yearsFromNow(2),
    })
    const match = quote.memo.match(/^~:alice:THOR:thor1owner:thor1owner::(\d+)$/)
    expect(match).not.toBeNull()
    const blocks = (2 * YEAR_SECONDS) / 6
    expect(Math.abs(Number(match?.[1]) - (CURRENT_HEIGHT + blocks))).toBeLessThanOrEqual(1)
  })
})
