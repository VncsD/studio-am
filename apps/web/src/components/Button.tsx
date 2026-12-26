import type { ComponentProps } from 'react'

const variants = {
  primary: 'bg-primary text-white',
  secondary: 'border-[1.5px] border-primary bg-surface text-primary-strong',
  soft: 'bg-peach-soft text-peach-text',
  danger: 'bg-danger text-white',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof variants
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`min-h-13 rounded-[14px] px-5 font-semibold disabled:opacity-60 ${variants[variant]} ${className}`}
    />
  )
}
