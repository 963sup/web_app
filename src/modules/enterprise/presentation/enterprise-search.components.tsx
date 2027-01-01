import { MenuRow, row } from '@/interfaces/shadcn/result-group'
import { Link } from '@tanstack/react-router'

export function EnterpriseResults({ enterprises }: { enterprises: ReadonlyArray<string> }) {
  return (
    <>
      {enterprises.map((x) => (
        <Link
          key={'ent:' + x}
          className={row}
          to="/enterprises/$enterprise"
          params={{ enterprise: x }}
        >
          <MenuRow icon="globe" tone="blue" label={x} />{' '}
        </Link>
      ))}
    </>
  )
}
