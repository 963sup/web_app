import { restoreAccount } from '../../domain/account.aggregate'
import { accountId } from '../../domain/account-id.vo'
import { readSnapshot } from '../../../../shared/primitives/snapshot'
import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Account } from '../../domain/account.aggregate'
import type { AccountRepository } from '../../domain/account.repository'

export function accounts(db: Database, tx: Transaction) {
  const records = db.collection('accounts')
  const index = db.collection('identities')
  async function load(id: ReturnType<typeof accountId>) {
    return readSnapshot(await tx.get(records.doc(id)), restoreAccount) ?? null
  }
  async function ownerOf(key: string) {
    const snapshot = await tx.get(index.doc(key))
    if (!snapshot.exists) return null
    const value: unknown = snapshot.get('userId')
    if (typeof value !== 'string') throw Error('Invalid binding')
    return accountId(value)
  }
  return {
    load,
    save(account: Account) {
      tx.set(records.doc(account.id), account)
    },
    release(key: string) {
      tx.delete(index.doc(key))
    },
    ownerOf,
    async reserve(proof: string) {
      const receipt = db.collection('proofs').doc(proof)
      if ((await tx.get(receipt)).exists) throw Error('Already exchanged')
    },
    async claim(key: string): Promise<AccountRepository> {
      const owner = await ownerOf(key)
      return {
        owner,
        load,
        save(account) {
          if (!owner) tx.create(index.doc(key), { userId: account.id })
          tx.set(records.doc(account.id), account)
        },
      }
    },
    consume(proof: string, userId: string) {
      tx.create(db.collection('proofs').doc(proof), {
        userId,
        expiresAt: new Date(Date.now() + 86400000),
      })
    },
  }
}
