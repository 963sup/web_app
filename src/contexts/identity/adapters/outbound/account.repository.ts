import type { Database, Transaction } from '../../../../infrastructure/firebase/admin.server'
import type { Identity } from '../../domain/external-identity.vo'
import type { Account } from '../../domain/account.aggregate'
import type { AccountRepository } from '../../domain/account.repository'

export function accounts(db: Database, tx: Transaction) {
  const records = db.collection('accounts')
  const index = db.collection('identities')
  async function load(id: string) {
    return ((await tx.get(records.doc(id))).data() as Account | undefined) ?? null
  }
  async function ownerOf(key: string) {
    const value = (await tx.get(index.doc(key))).get('userId')
    return typeof value === 'string' ? value : null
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
    stage(code: string, identity: Identity, receipt: string) {
      tx.create(db.collection('links').doc(code), {
        identity,
        receipt,
        expiresAtMs: Date.now() + 120000,
        expiresAt: new Date(Date.now() + 120000),
      })
    },
    async pending(code: string) {
      const link = (await tx.get(db.collection('links').doc(code))).data()
      if (!link || !Number.isSafeInteger(link.expiresAtMs) || Date.now() >= link.expiresAtMs)
        throw Error('Expired')
      return { identity: link.identity as Identity, receipt: String(link.receipt) }
    },
    finish(code: string, receipt: string, userId: string) {
      tx.delete(db.collection('links').doc(code))
      tx.update(db.collection('proofs').doc(receipt), { userId })
    },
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
