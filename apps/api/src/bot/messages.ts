import { formatCents, formatPhone, type PERIODS } from '@studio-am/shared'

type Period = (typeof PERIODS)[number]

const periods: Record<Period, string> = { morning: 'manhã', afternoon: 'tarde', evening: 'noite' }

const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const weekdayOf = (date: string) => weekdays[new Date(date).getUTCDay()]

const HALF_YEAR_MS = 182 * 24 * 60 * 60 * 1000

/** "sáb, 27/12", with the year when the day is far away: it may not be the one she meant. */
function formatDay(date: string, today: string): string {
  const [year, month, day] = date.split('-')
  const isFar = Math.abs(Date.parse(date) - Date.parse(today)) > HALF_YEAR_MS
  return `${weekdayOf(date)}, ${day}/${month}${isFar ? `/${year}` : ''}`
}

interface OrderSummary {
  description: string
  customerName: string
  isNewCustomer: boolean
  /** Only when it will be saved with the order. */
  newPhone?: string
  dueDate: string
  duePeriod: Period
  today: string
  paidCents?: number
}

interface ExistingOrder {
  description: string
  customerName: string
  dueDate: string
  receivedCents: number
}

interface MoneyReceived {
  order: ExistingOrder
  amountCents: number
  today: string
}

interface SummaryOrder extends Omit<ExistingOrder, 'customerName'> {
  duePeriod: Period
  customer: { name: string }
}

const summaryLine = ({ customer, description, receivedCents }: SummaryOrder, when: string) =>
  [
    `• ${when}`,
    shorten(customer.name, 30),
    shorten(description, 60),
    receivedCents ? `pago ${formatCents(receivedCents)}` : 'nenhum valor pago',
  ].join(' · ')

interface AgendaFilter {
  days?: { from: string; to: string }
  customerName?: string | null
}

const orderLine = ({ description, customerName, dueDate }: ExistingOrder, today: string) =>
  `• ${description} · ${customerName} · ${formatDay(dueDate, today)}`

const registered = ({ receivedCents }: ExistingOrder) =>
  receivedCents ? `Já registrado: ${formatCents(receivedCents)}` : 'Nenhum valor registrado'

const moneySummary = (title: string, { order, amountCents, today }: MoneyReceived) =>
  [
    title,
    orderLine(order, today),
    `• ${registered(order)}`,
    `• Recebido agora: ${formatCents(amountCents)}`,
    `• Soma: ${formatCents(order.receivedCents + amountCents)}`,
  ].join('\n')

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text

/** Telegram refuses more than 4096 characters. */
const MAX_LISTED = 25

/** Every text the bot sends lives here (pt-BR). */
export const botMessages = {
  textOnly: 'Por enquanto só entendo mensagens de texto.',
  help: [
    'Eu cuido dos pedidos. Você pode me mandar, por exemplo:',
    '• “Carla, bolo + 100 docinhos, sábado à tarde, 90 reais” (90 já pagos)',
    '• “Entregue pedido da Carla, 90 reais” (90 recebidos agora)',
    '• “Carla pagou os 90 que faltavam”',
    '• “Cancela o bolo da Carla de sábado”',
    '• “Quem tá me devendo?”',
    '• “Quais pedidos tenho em aberto?” ou “o que tenho essa semana?”',
    '',
    'Para corrigir um pedido ou qualquer outra coisa, use o app.',
  ].join('\n'),
  oneOrderAtATime: 'Parece que tem mais de um pedido aí. Me mande um de cada vez, por favor.',
  llmUnavailable:
    'Não consigo interpretar mensagens agora, e nada foi salvo. Por hoje, anote pelo app.',
  oldQuestion: 'Essa pergunta já foi encerrada. Nada mudou.',
  nothingPending: 'Não tem nenhuma pergunta esperando resposta. Nada mudou.',
  stillFailing: 'Estou com um problema para responder. Vou continuar tentando por umas 2 horas.',
  gaveUp:
    'Não consegui processar uma mensagem sua, e ela não foi salva. Mande de novo ou anote pelo app.',
  gaveUpUnsure:
    'Tive um problema e não consegui te responder. Confira no app se o que você mandou foi salvo.',
  cancel: 'cancelar',
  cancelled: 'Tudo bem, cancelei. Nada foi salvo.',
  periods,
  dailySummary: (orders: SummaryOrder[], today: string) => {
    const shown = orders.slice(0, MAX_LISTED)
    const section = (title: string, isToday: boolean) => {
      const inSection = (order: SummaryOrder) => (order.dueDate === today) === isToday
      const count = orders.filter(inSection).length
      if (count === 0) return []
      return [
        `${title} (${count})`,
        ...shown.filter(inSection).map((order) => {
          const when = periods[order.duePeriod]
          return summaryLine(order, isToday ? when : `${weekdayOf(order.dueDate)}, ${when}`)
        }),
      ]
    }
    const forToday = section('☀️ Bom dia! Pedidos de hoje', true)
    const others = orders.length - shown.length
    return [
      ...(forToday.length > 0 ? forToday : ['☀️ Bom dia! Nenhum pedido para hoje.']),
      ...section('Próximas 48h', false),
      ...(others > 0 ? [`… e mais ${others} no app.`] : []),
    ].join('\n')
  },
  agenda: (orders: SummaryOrder[], today: string, { days, customerName }: AgendaFilter) => {
    const about = [
      customerName ? ` de ${shorten(customerName, 40)}` : '',
      !days
        ? ''
        : days.from === days.to
          ? ` para ${formatDay(days.from, today)}`
          : ` de ${formatDay(days.from, today)} a ${formatDay(days.to, today)}`,
    ].join('')
    if (orders.length === 0) return `Nenhum pedido em aberto${about}.`
    const others = orders.length - MAX_LISTED
    return [
      `📋 Pedidos em aberto${about} (${orders.length})`,
      ...orders.slice(0, MAX_LISTED).map((order) => {
        const when = `${formatDay(order.dueDate, today)} · ${periods[order.duePeriod]}`
        return summaryLine(order, order.dueDate < today ? `⚠️ atrasado · ${when}` : when)
      }),
      ...(others > 0 ? [`… e mais ${others} no app.`] : []),
    ].join('\n')
  },
  createOrder: {
    finishFirst: (customerName?: string) =>
      `Antes, preciso terminar o pedido${customerName ? ` de ${customerName}` : ''}. Se você mandou outro, me mande de novo depois.`,
    askDescription: 'O que é o pedido?',
    askCustomerName: 'De quem é o pedido?',
    whichCustomer: (name: string) => `Encontrei mais de uma pessoa com o nome ${name}. Qual delas?`,
    someoneElse: 'É outra pessoa',
    nameTaken: (name: string) =>
      `Já existe ${name} nos clientes. Me diga um nome mais completo para essa outra pessoa.`,
    askPhone: (name: string, isNew: boolean) =>
      isNew
        ? `${name} ainda não está nos clientes. Qual é o telefone, com DDD?`
        : `${name} está sem telefone. Qual é o número, com DDD?`,
    phoneTaken: (name: string) => `Esse telefone já é de ${name}. Qual é o certo?`,
    askDueDate: 'Para que dia é o pedido?',
    askDuePeriod: 'Para qual período?',
    askPayment: 'Já tem algum valor pago desse pedido?',
    paid: 'sim',
    notPaidYet: 'ainda não',
    askAmount: 'Quanto já foi pago?',
    askEdit: 'O que você quer mudar?',
    confirm: 'confirmar',
    edit: 'editar',
    summary: (order: OrderSummary) =>
      [
        '🎂 Novo pedido',
        `• ${order.description}`,
        `• ${order.customerName}${order.isNewCustomer ? ' (novo cadastro)' : ''}`,
        ...(order.newPhone ? [`• ${formatPhone(order.newPhone)}`] : []),
        `• ${formatDay(order.dueDate, order.today)} · ${periods[order.duePeriod]}`,
        order.paidCents ? `• Já pago: ${formatCents(order.paidCents)}` : '• Nenhum valor pago',
      ].join('\n'),
    saved: '✅ Pedido anotado!',
    changedMeanwhile: 'Alguma coisa mudou nos clientes, e o pedido ainda não foi salvo.',
    invalidDescription: 'Esse texto é longo demais. Resuma o pedido, por favor.',
    invalidName: 'Não entendi o nome.',
    invalidPhone: 'Não entendi o telefone. Mande com o DDD, por exemplo: 48 99999-8888.',
    invalidAmount: 'Não entendi o valor. Mande só o número, por exemplo: 90 ou 90,50.',
    invalidDate: 'Não entendi o dia. Mande, por exemplo: sábado, amanhã ou 27/12.',
    invalidEdit: 'Não entendi o que mudar. Mande, por exemplo: é para domingo de manhã.',
  },
  orderAction: {
    askCustomerName: 'De quem é o pedido?',
    whichOrder: 'Encontrei mais de um pedido. Qual deles?',
    orderChoice: ({ description, customerName, dueDate }: ExistingOrder, today: string) =>
      `${formatDay(dueDate, today)} · ${customerName} · ${shorten(description, 40)}`,
    notFound: (customerName?: string) =>
      `Não encontrei nenhum pedido em aberto ou a cobrar${customerName ? ` de ${customerName}` : ''}. Se ele já foi finalizado, dá para corrigir pelo app.`,
    notActive: 'Esse pedido já foi finalizado ou cancelado. Nada mudou. Para corrigir, use o app.',
    cannotCancel: (customerName: string) =>
      `O pedido de ${customerName} já foi entregue e tem valor pago, então não dá para cancelar.`,
    askReceived: (order: ExistingOrder, today: string) =>
      [
        '📦 Pedido entregue',
        orderLine(order, today),
        `• ${registered(order)}`,
        order.receivedCents ? 'Recebeu mais algum valor?' : 'Recebeu algum valor?',
      ].join('\n'),
    receivedMore: 'sim',
    alreadyPaid: 'já estava pago',
    paysLater: 'vai pagar depois',
    askAmount: (order: ExistingOrder, today: string) =>
      [orderLine(order, today), `• ${registered(order)}`, 'Qual foi o valor recebido?'].join('\n'),
    deliverySummary: (received: MoneyReceived) => moneySummary('📦 Pedido entregue', received),
    paymentSummary: (received: MoneyReceived) => moneySummary('💰 Pagamento', received),
    isSettled: 'Ficou tudo pago?',
    settled: 'sim, finalizar',
    owes: 'ainda falta',
    confirm: 'confirmar',
    edit: 'editar',
    cancelSummary: (order: ExistingOrder, today: string) =>
      [
        '❌ Cancelar pedido?',
        orderLine(order, today),
        ...(order.receivedCents
          ? [
              `• O sinal de ${formatCents(order.receivedCents)} será desconsiderado (não entra no caixa)`,
            ]
          : []),
      ].join('\n'),
    confirmCancel: 'sim, cancelar',
    keep: 'não',
    giveUp: 'desistir',
    kept: 'Tudo bem, o pedido continua como estava.',
    cancelWhat: 'Para não ter dúvida, escolha uma das opções.',
    changedMeanwhile: 'O pedido mudou no app, e nada foi salvo ainda. Agora ele está assim:',
    saved: {
      complete: '✅ Pedido finalizado! A venda entrou no caixa.',
      owe: '⏳ Anotado. O pedido está em A cobrar.',
      pay: '✅ Pagamento registrado!',
      cancel: 'Pedido cancelado.',
    },
    receivables: (orders: (ExistingOrder & { customerPhone: string | null })[]) => {
      if (orders.length === 0) return 'Ninguém está te devendo. 🎉'
      const lines = orders.slice(0, MAX_LISTED).map((order) => {
        const phone = order.customerPhone ? formatPhone(order.customerPhone) : 'sem telefone'
        const received = order.receivedCents
          ? `já registrado: ${formatCents(order.receivedCents)}`
          : 'nenhum valor registrado'
        return `• ${shorten(order.customerName, 40)} · ${phone} · ${shorten(order.description, 60)} · ${received}`
      })
      const others = orders.length - lines.length
      if (others > 0) lines.push(`… e mais ${others} no app.`)
      return [`💸 A cobrar (${orders.length})`, ...lines].join('\n')
    },
  },
} as const
