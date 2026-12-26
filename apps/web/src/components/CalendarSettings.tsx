import { useState } from 'react'
import { useCalendarPath } from '../hooks/useCalendarPath'
import { ptBR } from '../i18n/pt-BR'
import { Button } from './Button'
import { FieldError } from './FieldError'
import { LoadError } from './LoadError'

const text = ptBR.settings.calendar

export function CalendarSettings() {
  const { data: path, isPending, isError } = useCalendarPath()
  const [copy, setCopy] = useState<'done' | 'failed'>()

  if (isPending) return <p className="text-muted-foreground">{ptBR.loading}</p>
  if (isError) return <LoadError />

  const { host, origin } = window.location

  return (
    <section className="flex w-full max-w-160 flex-col gap-4 rounded-[20px] border border-border bg-surface p-5 md:p-8">
      <h2 className="text-xl">{text.title}</h2>
      <p>{text.description}</p>
      {path === null ? (
        <p className="text-muted-foreground">{text.off}</p>
      ) : (
        <>
          {/* webcal: is how a link opens the Calendar app, which then asks to subscribe. */}
          <a
            href={`webcal://${host}${path}`}
            className="grid min-h-13 place-items-center rounded-[14px] bg-primary px-5 font-semibold text-white"
          >
            {text.subscribe}
          </a>
          <Button
            variant="secondary"
            onClick={() =>
              navigator.clipboard.writeText(`${origin}${path}`).then(
                () => setCopy('done'),
                () => setCopy('failed'),
              )
            }
          >
            {copy === 'done' ? text.copied : text.copy}
          </Button>
          {copy === 'failed' && <FieldError>{text.copyFailed}</FieldError>}
          <ul className="flex list-disc flex-col gap-2 pl-5 text-[15px] text-muted-foreground">
            {text.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
