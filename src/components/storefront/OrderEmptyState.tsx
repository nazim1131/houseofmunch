import { Link } from "@tanstack/react-router";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { Icon } from "@/components/common/Icon";
export function OrderEmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
      <StorefrontHeader right={null} />
      <main className="flex-1 max-w-5xl mx-auto w-full px-gutter-lg py-section-sm">
        <section className="rounded-2xl bg-light-surface-lowest p-gutter-xl text-center max-w-xl mx-auto shadow-sm flex flex-col items-center gap-gutter-md">
          <Icon name="shopping_bag" className="text-display-md" />
          <h1 className="font-headline text-headline-md text-light-on-surface">{title}</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">{message}</p>
          <Link
            to="/menu"
            className="px-gutter-xl py-gutter-md rounded-full bg-primary-red text-light-on-primary font-label text-label-lg"
          >
            Browse Menu
          </Link>
        </section>
      </main>
      <StorefrontFooter />
    </div>
  );
}
