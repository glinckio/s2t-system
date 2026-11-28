import { messages } from '@/messages/pt-BR';

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">{messages.home.comingSoon}</h1>
      <p className="text-muted-foreground">{messages.home.comingSoonDescription}</p>
    </main>
  );
}
