import type * as Repository from '../../../site/server/d1/repository.ts';
import type { PrincipalSlot } from '../../../site/server/d1/types.ts';

export type { InvitationPurpose } from '../../../site/server/d1/types.ts';

export type Slot = PrincipalSlot;

export interface BoundedOperationOptions {
  signal: AbortSignal;
  timeoutMs: number;
}

export interface PrincipalStatus {
  slot: Slot;
  state: 'unfilled' | 'active' | 'reset';
  generation: number | null;
  credentialState: 'active' | 'revoked' | null;
  credentialGeneration: number | null;
  activeSessions: number;
  operationalReservations: number;
}

type InvitationIdentity = Pick<
  Parameters<RepositoryApi['createInvitation']>[1],
  'invitationId' | 'tokenHash' | 'slot' | 'purpose' | 'createdAtMs' | 'expiresAtMs'
>;

export interface InvitationRecord extends InvitationIdentity {
  requiredGeneration: number | null;
  revokedAtMs: number | null;
  consumedAtMs: number | null;
}

export interface NotificationStatus {
  enabled: boolean;
  revision: number;
}

export interface MaintenanceSnapshot {
  principals: [PrincipalStatus, PrincipalStatus];
  invitations: InvitationRecord[];
  notification: NotificationStatus;
}

export interface StatusReader {
  readSnapshot(nowMs: number): Promise<MaintenanceSnapshot>;
  readPrincipal(slot: Slot, nowMs: number): Promise<PrincipalStatus>;
  readInvitationById(invitationId: string): Promise<InvitationRecord | null>;
  readOutstandingInvitations(slot: Slot, nowMs: number): Promise<InvitationRecord[]>;
  readNotification(): Promise<NotificationStatus>;
}

export type RepositoryApi = Pick<typeof Repository,
  | 'createInvitation'
  | 'revokeInvitation'
  | 'resetPrincipalAuthorization'
  | 'advancePrincipalGeneration'
  | 'revokePrincipalSessions'
  | 'setNotificationState'
>;

export interface JournalEntry extends InvitationIdentity {
  state: 'pending' | 'committed' | 'presented';
}

export interface JournalStore {
  list(): Promise<JournalEntry[]>;
  replace(entry: JournalEntry): Promise<void>;
  remove(invitationId: string): Promise<void>;
}

export interface InvitationPresentation {
  invitationId: string;
  url: string;
}
