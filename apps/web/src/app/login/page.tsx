import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { BrandLockup, Logo } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { messages } from '@/messages/pt-BR';
import { LoginForm } from './login-form';

const t = messages.admin.login;

export default function LoginPage() {
  return (
    <main className="bg-background grid min-h-svh flex-1 lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel: purple poster with the crest (large screens only). */}
      <section
        aria-hidden
        className="relative isolate hidden overflow-hidden bg-[linear-gradient(150deg,#7b3ad3_0%,#6d2ec0_40%,#3b1873_100%)] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14"
      >
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_100%_0%,rgb(255_255_255/0.2),transparent_60%),radial-gradient(60%_50%_at_0%_100%,rgb(245_184_46/0.18),transparent_60%)]" />
        <Logo className="pointer-events-none absolute -right-28 -bottom-28 -z-10 size-[520px] opacity-[0.14]" />

        <span className="inline-flex items-center gap-3">
          <Logo className="size-11 ring-2 ring-white/25" />
          <span className="font-display text-base tracking-[-0.02em] uppercase">
            {messages.app.fullName}
          </span>
        </span>

        <div className="poster-stagger flex max-w-md flex-col gap-5">
          <span className="eyebrow text-sun">{t.panelEyebrow}</span>
          <p className="poster-big text-[4.25rem] leading-[0.88] xl:text-[5rem]">
            {t.panelTitle[0]}
            <br />
            <span className="text-sun">{t.panelTitle[1]}</span>
            <br />
            {t.panelTitle[2]}
          </p>
          <p className="max-w-sm text-base text-white/80">{t.panelText}</p>
        </div>

        <p className="text-xs text-white/60">{messages.app.poweredBy}</p>
      </section>

      {/* Form side. */}
      <section className="relative isolate flex flex-col px-5 py-6 sm:px-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)] lg:hidden"
        />
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground inline-flex h-10 items-center gap-1.5 rounded-full text-sm font-medium transition-colors"
          >
            <ArrowLeftIcon className="size-4" aria-hidden />
            {t.backToSite}
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-10">
          <div className="flex flex-col gap-5">
            <BrandLockup subtitle={messages.app.description} className="lg:hidden" />
            <div className="flex flex-col gap-1.5">
              <h1 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">
                {t.title}
              </h1>
              <p className="text-muted-foreground text-sm">{t.subtitle}</p>
            </div>
          </div>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>

        <p className="text-muted-foreground text-center text-xs lg:hidden">
          {messages.app.poweredBy}
        </p>
      </section>
    </main>
  );
}
