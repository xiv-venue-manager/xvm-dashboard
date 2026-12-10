export interface RaffleSplit {
  pot: number
  winnersTake: number
  venueTake: number
}

export function raffleSplit(ticketCount: number, costPerTicket: number, winnerBasisPoints: number): RaffleSplit {
  const pot = ticketCount * costPerTicket
  const winnersTake = Math.floor((pot * winnerBasisPoints) / 10_000)
  return { pot, winnersTake, venueTake: pot - winnersTake }
}

export function formatGilExact(amount: number): string {
  return `${amount.toLocaleString("en-GB")} gil`
}
