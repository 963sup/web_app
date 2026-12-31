import { expect, test } from 'vitest'
import {
  parseWorkspace,
  validateWorkspaceResult,
} from '../../src/interfaces/web/workspace-contract'

test('documents workspace contracts validate all six actions and conflict results', () => {
  const summary = {
    id: 'doc-1',
    organizationId: 'acme',
    title: 'Guide',
    currentVersion: 2,
    createdByLabel: '@owner',
    createdAt: 100,
    updatedByLabel: '@owner',
    updatedAt: 200,
  }
  const revision = {
    documentId: 'doc-1',
    organizationId: 'acme',
    version: 2,
    title: 'Guide',
    content: '# Hello',
    authorLabel: '@owner',
    createdAt: 200,
  }

  const listReq = parseWorkspace({ op: 'documents', action: 'list', org: 'acme' })
  expect(validateWorkspaceResult(listReq, { canEdit: true, documents: [summary] })).toEqual({
    canEdit: true,
    documents: [summary],
  })

  const viewReq = parseWorkspace({
    op: 'documents',
    action: 'view',
    org: 'acme',
    documentId: 'doc-1',
  })
  expect(validateWorkspaceResult(viewReq, { canEdit: false, document: summary, revision })).toEqual(
    {
      canEdit: false,
      document: summary,
      revision,
    },
  )

  const revisionsReq = parseWorkspace({
    op: 'documents',
    action: 'revisions',
    org: 'acme',
    documentId: 'doc-1',
  })
  expect(
    validateWorkspaceResult(revisionsReq, {
      canEdit: true,
      document: summary,
      revisions: [
        {
          documentId: 'doc-1',
          version: 2,
          title: 'Guide',
          authorLabel: '@owner',
          createdAt: 200,
        },
      ],
    }),
  ).toBeTruthy()

  const revisionReq = parseWorkspace({
    op: 'documents',
    action: 'revision',
    org: 'acme',
    documentId: 'doc-1',
    version: 1,
  })
  expect(
    validateWorkspaceResult(revisionReq, { canEdit: true, document: summary, revision }),
  ).toBeTruthy()

  const createReq = parseWorkspace({
    op: 'documents',
    action: 'create',
    org: 'acme',
    title: 'Guide',
    content: '# Hello',
  })
  expect(validateWorkspaceResult(createReq, { document: summary, revision })).toEqual({
    document: summary,
    revision,
  })

  const updateReq = parseWorkspace({
    op: 'documents',
    action: 'update',
    org: 'acme',
    documentId: 'doc-1',
    expectedVersion: 1,
    title: 'Guide',
    content: '# Updated',
  })
  expect(
    validateWorkspaceResult(updateReq, { kind: 'updated', document: summary, revision }),
  ).toEqual({ kind: 'updated', document: summary, revision })
  expect(validateWorkspaceResult(updateReq, { kind: 'conflict', currentVersion: 2 })).toEqual({
    kind: 'conflict',
    currentVersion: 2,
  })

  expect(() =>
    parseWorkspace({
      op: 'documents',
      action: 'update',
      org: 'acme',
      documentId: 'doc-1',
      title: 'Guide',
      content: '# Missing expectedVersion',
    }),
  ).toThrow()
  expect(() => validateWorkspaceResult(updateReq, { kind: 'unknown', currentVersion: 2 })).toThrow()
  expect(() =>
    parseWorkspace({ op: 'documents', action: 'list', org: 'acme', extra: true }),
  ).toThrow()
})
