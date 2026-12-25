import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { formatNumber } from "@/game/format";
import { readResult } from "./result";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load({ searchParams }: Props) {
  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const query = new URLSearchParams(
    ["s", "k", "a", "h", "t"].map((key) => [key, one(key) ?? ""]),
  );
  return { result: readResult(one), card: `/share/card?${query}` };
}

/** Social sites read these tags to show the card under the link. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { result, card } = await load(props);
  const title = `${formatNumber(result.score)} points in Ghostline`;
  const description = "All sectors cleared. Can you do the same?";
  // Pictures have to be named by their full address.
  const sent = await headers();
  const host = sent.get("x-forwarded-host") ?? sent.get("host");
  const protocol = sent.get("x-forwarded-proto") ?? "https";
  const images = [{ url: card, width: 1200, height: 630, alt: title }];
  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_SITE_URL || `${protocol}://${host}`,
    ),
    title,
    description,
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

/** Where someone who follows a shared link lands. */
export default async function SharePage(props: Props) {
  const { result, card } = await load(props);
  return (
    <main className="screen">
      {/* Drawn on request, so there is nothing for next/image to optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={card}
        alt={`${formatNumber(result.score)} points, all sectors cleared`}
        style={{ width: "min(900px, 94vw)", borderRadius: 14 }}
      />
      <Link href="/">Play Ghostline</Link>
    </main>
  );
}
