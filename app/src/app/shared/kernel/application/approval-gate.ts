export type ApprovalGateCheckKey = 'routeApproved' | 'budgetApproved' | 'membersConfirmed';

export interface ApprovalGateSnapshot {
  readonly routeApproved: boolean;
  readonly budgetApproved: boolean;
  readonly membersConfirmed: boolean;
  readonly routeName: string | null;
  readonly stopsCount: number;
  readonly legsCount: number;
  readonly estimateLabel: string;
  readonly confirmedCount: number;
  readonly hasDates: boolean;
}
