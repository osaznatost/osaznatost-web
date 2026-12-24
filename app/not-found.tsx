import Link from "next/link";
import { Page, Title } from "@/components/ui";

export const metadata = { title: "Няма такава страница" };

// Вместо английското „This page could not be found.“ по подразбиране.
export default function NotFound() {
  return (
    <Page narrow>
      <Title kicker="Грешка 404" lead="Адресът е грешен или страницата е преместена. Опитайте търсачката или започнете от началото.">Няма такава страница</Title>
      <form action="/tarsene" className="flex gap-2 max-w-xl mb-6">
        <input name="q" placeholder="Търси: фирма, закон, депутат, село…" className="flex-1 min-w-0 rounded ring-1 ring-rule px-3 py-2.5 text-[16px] bg-white" />
        <button className="bg-red text-white rounded px-4 font-semibold">Търси</button>
      </form>
      <ul className="text-[15px] space-y-1">
        <li><Link href="/">Начало</Link></li>
        <li><Link href="/parlament">Парламент</Link></li>
        <li><Link href="/mesta">Области и общини</Link></li>
        <li><Link href="/porachki">Обществени поръчки</Link></li>
      </ul>
    </Page>
  );
}
