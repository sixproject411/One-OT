export type OverviewHistoryRequest = {
  deviceKey: string
  fromMillis: number
  toMillis: number
  reloadKey: number
}

export function isOverviewHistoryRequestComplete(
  completedRequest: OverviewHistoryRequest,
  request: OverviewHistoryRequest,
): boolean {
  return completedRequest.deviceKey === request.deviceKey
    && completedRequest.fromMillis === request.fromMillis
    && completedRequest.toMillis === request.toMillis
    && completedRequest.reloadKey === request.reloadKey
}
