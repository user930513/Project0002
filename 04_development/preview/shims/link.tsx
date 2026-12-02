import { useRouter } from "./router";
export default function Link({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const router = useRouter();
  return <a href={"#" + href.replace(/^\//, "")} {...rest} onClick={(e) => { e.preventDefault(); router.push(href); }}>{children}</a>;
}
