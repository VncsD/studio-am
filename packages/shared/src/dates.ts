// en-CA formats dates as YYYY-MM-DD.
const saoPauloDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The calendar day in São Paulo at a given instant. At 22:00 there, it is already tomorrow in UTC. */
export const saoPauloDate = (instant: Date): string => saoPauloDay.format(instant)
