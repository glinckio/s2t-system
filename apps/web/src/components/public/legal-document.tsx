'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { messages } from '@/messages/pt-BR';

/** Registration terms and privacy policy share this shape (see messages.terms / .privacy). */
export interface LegalDocument {
  title: string;
  updated: string;
  sections: readonly { heading: string; body: string }[];
}

export function LegalSections({ document }: { document: LegalDocument }) {
  return (
    <div className="flex flex-col gap-5">
      {document.sections.map((section) => (
        <section key={section.heading} className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">{section.heading}</h3>
          <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
            {section.body}
          </p>
        </section>
      ))}
    </div>
  );
}

/** Full document in a modal; "Li e concordo" also ticks the matching form checkbox. */
export function LegalDialog({
  document,
  open,
  onOpenChange,
  onAccept,
}: {
  document: LegalDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAccept: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(85svh,760px)] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="poster-big text-3xl">{document.title}</DialogTitle>
          <DialogDescription>{document.updated}</DialogDescription>
        </DialogHeader>
        <div className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6 text-[15px]">
          <LegalSections document={document} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            {messages.register.legalClose}
          </DialogClose>
          <Button
            type="button"
            onClick={() => {
              onAccept();
              onOpenChange(false);
            }}
          >
            {messages.register.legalAccept}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
