import { restoreAccount } from '../domain/identity-account.aggregates'
import { accountId } from '../domain/identity-account-id.value-objects'
import { snapshotReader } from '../../../shared/primitives/snapshot'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Account } from '../domain/identity-account.aggregates'
import type { AccountRepository } from '../domain/identity-account.repositories'

export type HandleEntry = { kind: 'user' | 'organization'; targetId: string }

export function accounts(db: Database, tx: Transaction) {
  const records = db.collection('accounts')
  const index = db.collection('identities')
  const handles = db.collection('handles')
  const users = snapshotReader((id) => tx.get(records.doc(id)), restoreAccount)
  async function load(id: ReturnType<typeof accountId>) {
    return (await users.get(id)) ?? null
  }
  function save(account: Account) {
    users.set(account.id, account)
    tx.set(records.doc(account.id), account)
  }
  async function ownerOf(key: string) {
    const snapshot = await tx.get(index.doc(key))
    if (!snapshot.exists) return null
    const value: unknown = snapshot.get('userId')
    if (typeof value !== 'string') throw Error('Invalid binding')
    return accountId(value)
  }
  async function resolveHandle(slug: string): Promise<HandleEntry | null> {
    const snapshot = await tx.get(handles.doc(slug))
    if (!snapshot.exists) return null
    const kind: unknown = snapshot.get('kind')
    const targetId: unknown = snapshot.get('targetId')
    if ((kind !== 'user' && kind !== 'organization') || typeof targetId !== 'string' || !targetId)
      throw Error('Invalid handle')
    return { kind, targetId }
  }
  return {
    load,
    save,
    release(key: string) {
      tx.delete(index.doc(key))
    },
    ownerOf,
    resolveHandle,
    claimHandle(slug: string, kind: 'user' | 'organization', targetId: string) {
      tx.create(handles.doc(slug), { kind, targetId })
    },
    releaseHandle(slug: string) {
      tx.delete(handles.doc(slug))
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
          save(account)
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
