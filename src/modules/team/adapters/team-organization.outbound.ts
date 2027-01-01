import { readSnapshot, requiredSnapshot } from '../../../shared/primitives/snapshot'
import { invariant, canonicalSlug as teamSlug, uuidV4 } from '../../../shared/primitives/values'
import type { Assignment, Team } from '../domain/team-organization.aggregates'
import { familyPattern } from '../../../shared/kernel/job-code'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { Teams } from '../domain/team-organization.repositories'

type Row = Record<string, unknown>
function restoreTeam(id: string, r: Row): Team {
  const slug = teamSlug(id)
  invariant(
    slug === id &&
      id === r.team &&
      typeof r.parent === 'string' &&
      r.parent !== id &&
      (!r.parent || teamSlug(r.parent) === r.parent),
  )
  const result: Team = { team: slug, parent: r.parent }
  if (r.staffing !== undefined) {
    const s = r.staffing as Team['staffing']
    invariant(
      s &&
        typeof s.code === 'string' &&
        familyPattern.test(s.code) &&
        typeof s.name === 'string' &&
        !!s.name.trim() &&
        Number.isSafeInteger(s.revision) &&
        s.revision > 0,
    )
    result.staffing = s
  }
  return result
}
function assignment(id: string, r: Row): Assignment {
  invariant(
    typeof r.team === 'string' &&
      teamSlug(r.team) === r.team &&
      typeof r.userId === 'string' &&
      id === r.team + '_' + uuidV4(r.userId) &&
      (r.role === 'maintainer' || r.role === 'member'),
  )
  return { team: r.team, userId: r.userId, role: r.role }
}

export function teams(db: Database, tx: Transaction, org: string): Teams {
  const root = db.collection('organizations').doc(org)
  const nodes = root.collection('teams')
  const links = root.collection('teamMemberships')
  const ref = (team: string, user: string) => links.doc(team + '_' + user)
  const versions = new Map<string, string>()
  function remember(doc: { id: string; createTime?: { seconds: number; nanoseconds: number } }) {
    const t = doc.createTime
    const key = t ? doc.id + '@' + t.seconds + '.' + t.nanoseconds : ''
    versions.set(doc.id, key)
    return key
  }
  return {
    async version(team) {
      const id = teamSlug(team)
      return versions.get(id) ?? remember(await tx.get(nodes.doc(id)))
    },
    async configure(team, code, name, revision) {
      if (
        !name ||
        name.length > 80 ||
        !familyPattern.test(code) ||
        !Number.isSafeInteger(revision) ||
        revision < 1
      )
        throw Error('Invalid team')
      const slug = teamSlug(team || code)
      const existing = await this.find(slug)
      if (
        Boolean(team) !== Boolean(existing) ||
        (existing?.staffing && existing.staffing.code !== code) ||
        (existing?.staffing?.revision ?? 0) !== revision - 1
      )
        throw Error('Team staffing conflict')
      // Serialize claims on the same code even when competing teams are different documents.
      if (revision === 1) tx.create(root.collection('staffingCodes').doc(code), { team: slug })
      this.save({
        ...existing,
        team: slug,
        parent: existing?.parent ?? '',
        staffing: { code, name, revision },
      })
    },
    async all() {
      return (await tx.get(nodes)).docs.map((d) => {
        remember(d)
        return requiredSnapshot(d, restoreTeam)
      })
    },
    async hasChildren(team) {
      return !(await tx.get(nodes.where('parent', '==', team).limit(1))).empty
    },
    async find(team) {
      const doc = await tx.get(nodes.doc(team))
      remember(doc)
      return readSnapshot(doc, restoreTeam)
    },
    save(team) {
      tx.set(nodes.doc(team.team), team)
    },
    deleteTeam(team) {
      tx.delete(nodes.doc(team))
    },
    async direct(team, user) {
      return readSnapshot(await tx.get(ref(team, user)), assignment)
    },
    async assignments(user) {
      return (await tx.get(links.where('userId', '==', user))).docs.map((d) =>
        requiredSnapshot(d, assignment),
      )
    },
    async roster(team, cursor) {
      const query = links.where('team', '==', team).orderBy('__name__').limit(25)
      return (await tx.get(cursor ? query.startAfter(team + '_' + cursor) : query)).docs.map((d) =>
        requiredSnapshot(d, assignment),
      )
    },
    assign(entry) {
      tx.set(ref(entry.team, entry.userId), entry)
    },
    drop(team, user) {
      tx.delete(ref(team, user))
    },
  }
}
