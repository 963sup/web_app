import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { restoreProject, restoreProjectItem } from '../domain/project-project.aggregates'
import { restoreProjectField } from '../domain/project-project-field.aggregates'
import type { ProjectStore } from '../domain/project-project.repositories'

export function projectStore(db: Database, tx: Transaction): ProjectStore {
  const projects = db.collection('projects')
  const items = db.collection('projectItems')
  const fields = db.collection('projectFields')
  const ownerKey = (kind: string, ownerId: string) => kind + ':' + ownerId
  const key = (kind: string, ownerId: string, num: number) => ownerKey(kind, ownerId) + ':' + num
  return {
    async list(kind, ownerId) {
      return (await tx.get(projects.where('ownerKey', '==', ownerKey(kind, ownerId)))).docs.map(
        (doc) => requiredSnapshot(doc, restoreProject),
      )
    },
    async byNumber(kind, ownerId, num) {
      return readSnapshot(await tx.get(projects.doc(key(kind, ownerId, num))), restoreProject)
    },
    save(value) {
      tx.set(projects.doc(key(value.ownerKind, value.ownerId, value.number)), {
        ...value,
        ownerKey: ownerKey(value.ownerKind, value.ownerId),
      })
    },
    async items(projectId) {
      return (await tx.get(items.where('projectId', '==', projectId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreProjectItem),
      )
    },
    async item(id) {
      return readSnapshot(await tx.get(items.doc(id)), restoreProjectItem)
    },
    saveItem(value) {
      tx.set(items.doc(value.id), value)
    },
    deleteItem(id) {
      tx.delete(items.doc(id))
    },
    async fields(projectId) {
      return (await tx.get(fields.where('projectId', '==', projectId))).docs.map((doc) =>
        requiredSnapshot(doc, restoreProjectField),
      )
    },
    async field(id) {
      return readSnapshot(await tx.get(fields.doc(id)), restoreProjectField)
    },
    saveField(value) {
      tx.set(fields.doc(value.id), value)
    },
    deleteField(id) {
      tx.delete(fields.doc(id))
    },
  }
}

export async function projectCount(db: Database, tx: Transaction, kind: string, owner: string) {
  return (
    await tx.get(
      db
        .collection('projects')
        .where('ownerKey', '==', kind + ':' + owner)
        .count(),
    )
  ).data().count
}
