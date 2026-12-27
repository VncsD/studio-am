import { formatCents, formatPhone, type PERIODS } from '@studio-am/shared'

type Period = (typeof PERIODS)[number]

const periods: Record<Period, string> = { morning: 'manhã', afternoon: 'tarde', evening: 'noite' }

const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const HALF_YEAR_MS = 182 * 24 * 60 * 60 * 1000

/** "sáb, 27/12", with the year when the day is far away: it may not be the one she meant. */
function formatDay(date: string, today: string): string {
  const [year, month, day] = date.split('-')
  const isFar = Math.abs(Date.parse(date) - Date.parse(today)) > HALF_YEAR_MS
  const weekday = weekdays[new Date(date).getUTCDay()]
  return `${weekday}, ${day}/${month}${isFar ? `/${year}` : ''}`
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

/** Every text the bot sends lives here (pt-BR). */
export const botMessages = {
  textOnly: 'Por enquanto só entendo mensagens de texto.',
  help: [
    'Por enquanto eu só anoto pedidos novos. Me mande tudo em uma mensagem, por exemplo:',
    '“Carla, bolo + 100 docinhos, sábado à tarde, 90 reais”',
    '(90 reais é o que já foi pago.)',
    '',
    'Para o resto, use o app.',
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
} as const
