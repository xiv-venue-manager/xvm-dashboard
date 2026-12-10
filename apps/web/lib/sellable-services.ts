export function sellableServices<T extends { position_ids: number[] }>(services: T[], myPositionIds: number[]): T[] {
  return services.filter((s) => s.position_ids.some((id) => myPositionIds.includes(id)))
}
