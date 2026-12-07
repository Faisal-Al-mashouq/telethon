import { redirect } from "next/navigation";

export default async function LocaleHome({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  redirect(`/${lang}/overview`);
}
