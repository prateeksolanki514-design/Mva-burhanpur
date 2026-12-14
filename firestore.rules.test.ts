/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Documents and verifies expected PERMISSION_DENIED outcomes for every invariant.
 */

export interface SecurityTestCase {
  id: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED' | 'ALLOW';
  description: string;
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    collection: '/users/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks self-assigned ADMIN role during user profile creation',
    payload: { uid: 'attacker1', displayName: 'Attacker', role: 'ADMIN' },
  },
  {
    id: 'DD-02',
    collection: '/userRecords/{recordId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks shadow/ghost fields via keys().hasOnly() blueprint check',
    payload: { ownerId: 'u1', title: 'Note', category: 'Note', content: 'Hi', isAdmin: true },
  },
  {
    id: 'DD-03',
    collection: '/admins/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks email spoofing when email_verified is false',
    payload: { uid: 'spoof1', email: 'prateeksolanki514@gmail.com', email_verified: false },
  },
  {
    id: 'DD-04',
    collection: '/users/{userA}/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Blocks cross-user PII read on isolated private subcollection',
    payload: { callerUid: 'userB', targetUid: 'userA' },
  },
  {
    id: 'DD-05',
    collection: '/users/{uid}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Requires atomic creation of /private/info via existsAfter()',
    payload: { uid: 'u2', displayName: 'No Private Doc', role: 'MEMBER' },
  },
  {
    id: 'DD-06',
    collection: '/cloudStudents/{badId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects malformed document IDs failing isValidId() regex',
    payload: { docId: '../invalid$id', schoolId: 'STU-10A-001' },
  },
  {
    id: 'DD-07',
    collection: '/cloudStudents/{studentId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects ownerId spoofing on creation',
    payload: { callerUid: 'userA', ownerId: 'userB', schoolId: 'STU-10A-001' },
  },
  {
    id: 'DD-08',
    collection: '/cloudStudents/{studentId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Prevents mutating immutable createdAt or ownerId fields',
    payload: { ownerId: 'someoneElse', createdAt: '1999-01-01T00:00:00Z' },
  },
  {
    id: 'DD-09',
    collection: '/cloudNotices/{noticeId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects forged client timestamps not equal to request.time',
    payload: { title: 'Notice', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-10',
    collection: '/cloudFees/{feeId}',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Locks Paid fee invoices against non-admin modifications',
    payload: { existingStatus: 'Paid', newAmount: 0 },
  },
  {
    id: 'DD-11',
    collection: '/userRecords/{recordId}',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Enforces max string size (4000) and bounded tags array (<= 10)',
    payload: { contentLength: 50000, tagsCount: 15 },
  },
  {
    id: 'DD-12',
    collection: '/cloudStudents',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Prevents non-admin list scraping across other users student PII',
    payload: { callerUid: 'userB', ownerFilter: 'none' },
  },
];
