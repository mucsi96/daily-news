import { EditionPage } from "@/edition/EditionPage"
import { FrontPage } from "@/edition/FrontPage"
import { EditionNotice } from "@/edition/notices"
import { ProfileMenu } from "@/profile/ProfileMenu"
import { SettingsPage } from "@/settings/SettingsPage"

const editionPath = /^\/editions\/(\d{4}-\d{2}-\d{2})$/

export function App() {
  const { pathname } = window.location
  const date = editionPath.exec(pathname)?.[1]

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 md:px-8 print:max-w-none print:p-0">
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <p className="text-sm text-muted-foreground italic">
          Hírek, amelyekért érdemes felkelni
        </p>
        <h1 className="font-nameplate text-[clamp(2.75rem,7vw,5.5rem)] leading-none print:text-[4.5rem]">
          Daily News
        </h1>
        <div className="flex flex-col items-end gap-2">
          <p className="text-right text-sm text-muted-foreground italic">
            Birmensdorfi kiadás
          </p>
          <div className="print:hidden">
            <ProfileMenu />
          </div>
        </div>
      </header>
      {pathname === "/" ? (
        <FrontPage />
      ) : pathname === "/settings" ? (
        <SettingsPage />
      ) : date ? (
        <EditionPage date={date} />
      ) : (
        <EditionNotice title="Ilyen oldal nincs a lapban." />
      )}
    </div>
  )
}
