'use client'

import { Separator as SeparatorPrimitive } from '@base-ui/react/separator'
import { cn } from './utils'

function Separator({
  className,
  inset = false,
  orientation = 'horizontal',
  ...props
}: SeparatorPrimitive.Props & { inset?: boolean }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        'shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch',
        inset && orientation === 'horizontal' && '[clip-path:inset(0_0_0_4rem)]',
        className,
      )}
      {...props}
    />
  )
}

export { Separator }
