import { row } from '@/interfaces/shadcn/result-group'
import { Icon } from '@/interfaces/shadcn/icon'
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
          <Icon name="building" className="size-4" />
          {x}
        </Link>
      ))}
    </>
  )
}
