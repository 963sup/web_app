import * as React from 'react'
import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from './utils'

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-muted-foreground bg-transparent px-2.5 py-1 text-base transition-colors file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:ring-destructive/40',
        className,
      )}
      {...props}
    />
  )
}

export function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function submitForm(save: (form: HTMLFormElement) => void) {
  return (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    save(event.currentTarget)
  }
}

export function RequiredText({
  label,
  className,
  ...props
}: React.ComponentProps<'input'> & { label: string }) {
  const id = React.useId()
  const [message, setMessage] = React.useState('')
  const error = id + '-error'
  return (
    <div className={cn('grid min-w-0 content-start gap-1.5 text-sm', className)}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Input
        name="title"
        maxLength={props.name && props.name !== 'title' ? undefined : 200}
        pattern=".*\S.*"
        required
        {...props}
        id={id}
        aria-invalid={!!message}
        aria-describedby={message ? error : undefined}
        onInvalid={(e) => {
          e.preventDefault()
          const input = e.currentTarget
          setMessage(
            input.value.trim()
              ? input.placeholder || input.validationMessage
              : '請輸入' + label + '，不能只填空白。',
          )
          if (input === input.form?.querySelector(':invalid')) input.focus()
        }}
        onInput={(e) => {
          if (e.currentTarget.validity.valid) setMessage('')
        }}
      />
      {message && (
        <span role="alert" id={error} className="text-destructive">
          {message}
        </span>
      )}
    </div>
  )
}
