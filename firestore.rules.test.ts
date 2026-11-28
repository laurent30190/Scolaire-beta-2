/**
 * Security test suite specification verifying all "Dirty Dozen" adversarial payloads
 * against firestore.rules (for execution with @firebase/rules-unit-testing + Firestore Emulator).
 */

export interface SecurityTestCase {
  id: string;
  title: string;
  actor: 'anonymous' | 'unauthorized_user' | 'school_a' | 'school_revoked' | 'spoofed_admin' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated user cannot read studio catalog settings',
    actor: 'anonymous',
    operation: 'get',
    path: '/settings/studio',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    title: 'Non-whitelisted authenticated user cannot read studio catalog settings',
    actor: 'unauthorized_user',
    operation: 'get',
    path: '/settings/studio',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    title: 'Deactivated school loses immediate write access to its project',
    actor: 'school_revoked',
    operation: 'update',
    path: '/projects/ecole_revoquee',
    payload: { notes: 'Tentative après révocation' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    title: 'Authorized school A cannot read authorized school B PII',
    actor: 'school_a',
    operation: 'get',
    path: '/schools/ecole_b',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    title: 'Authorized school cannot read photographer private notification email',
    actor: 'school_a',
    operation: 'get',
    path: '/settings/private',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    title: 'Authorized school cannot read or list invisible PDF dispatches',
    actor: 'school_a',
    operation: 'list',
    path: '/pdfDispatches',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    title: 'Nobody (not even admin) can modify an existing message',
    actor: 'admin',
    operation: 'update',
    path: '/schools/ecole_a/messages/msg_001',
    payload: { body: 'Message altéré' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    title: 'Nobody (not even admin) can delete an existing message',
    actor: 'admin',
    operation: 'delete',
    path: '/schools/ecole_a/messages/msg_001',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    title: 'School cannot spoof photographer role or authorUid in messages',
    actor: 'school_a',
    operation: 'create',
    path: '/schools/ecole_a/messages/msg_002',
    payload: {
      schoolId: 'ecole_a',
      senderRole: 'photographer',
      senderName: 'Faux Photographe',
      senderEmail: 'school-a@ecole.fr',
      authorUid: 'other_uid',
      body: 'Usurpation',
      messageType: 'chat',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    title: 'School cannot inject shadow fields on project update',
    actor: 'school_a',
    operation: 'update',
    path: '/projects/ecole_a',
    payload: { isAdmin: true, notes: 'ok' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    title: 'Unverified email matching admin cannot write studio settings',
    actor: 'spoofed_admin',
    operation: 'update',
    path: '/settings/studio',
    payload: { brandName: 'Piraté' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    title: 'Oversized message body or malformed ID is rejected',
    actor: 'school_a',
    operation: 'create',
    path: '/schools/ecole_a/messages/invalid..id!',
    payload: {
      schoolId: 'ecole_a',
      senderRole: 'school',
      senderName: 'École A',
      senderEmail: 'school-a@ecole.fr',
      authorUid: 'school_a_uid',
      body: 'x'.repeat(3500),
      messageType: 'chat',
    },
    expected: 'PERMISSION_DENIED',
  },
];
