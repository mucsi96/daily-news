import { useQuery } from "@tanstack/react-query"
import { UserIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getJson } from "@/http"

/** The signed-in user, as the gateway's `/oauth2/userinfo` describes them. */
type UserInfo = {
  email: string
  additionalClaims?: { name?: string }
}

/** The reader's name, or their email address when the profile has no name. */
function useReaderName() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: () => getJson<UserInfo>("/oauth2/userinfo"),
    // The profile doesn't change while the page is open.
    staleTime: Infinity,
    select: (user) => user.additionalClaims?.name || user.email,
  })
}

/** The first letters of the name's first and last word. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  const first = words[0]?.[0] ?? ""
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : ""
  return (first + last).toUpperCase()
}

/**
 * The reader's initials in the header, opening a menu with their name, the settings and, when the
 * page shows an edition, printing it.
 */
export function ProfileMenu({ printable }: { printable: boolean }) {
  const { data: name } = useReaderName()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Profilmenü"
          className="rounded-full border-rule font-headline font-bold shadow-none"
        >
          {name ? initials(name) : <UserIcon aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      {/* "Nyomtatás" opens the print dialog while the menu is still open. */}
      <DropdownMenuContent align="end" className="min-w-48 print:hidden">
        {name && (
          <>
            <DropdownMenuLabel>{name}</DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <a href="/settings">Beállítások</a>
        </DropdownMenuItem>
        {printable && (
          <DropdownMenuItem onSelect={() => window.print()}>
            Nyomtatás
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
