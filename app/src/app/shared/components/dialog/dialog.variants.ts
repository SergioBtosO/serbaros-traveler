import { cva, type VariantProps } from 'class-variance-authority';

export const dialogVariants = cva(
  'bg-popover text-popover-foreground ring-foreground/15 fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[var(--z-dialog-width,100%)] max-w-[calc(100%-1.5rem)] -translate-1/2 flex-col gap-4 overflow-y-auto rounded-2xl px-4 pt-4 pb-0 text-sm shadow-2xl ring-1 outline-none max-md:h-[calc(100dvh-2rem)] md:max-w-[calc(100%-2rem)] md:gap-5 md:px-6 md:pt-6 md:pb-0',
);

/** Classes of the mask behind a dialog, shared by the declarative form and the service. */
// A marker, so the style decides how dark and how blurred the mask is. The CDK takes one class per entry.
export const DIALOG_BACKDROP_CLASSES = 'bg-black/45 supports-backdrop-filter:backdrop-blur-sm'
  .split(' ')
  .filter(Boolean);

export const dialogHeaderVariants = cva('flex shrink-0 flex-col gap-2.5 pb-2');

export const dialogTitleVariants = cva(
  'text-base leading-none font-medium wrap-anywhere font-heading',
);

export const dialogDescriptionVariants = cva(
  'text-muted-foreground text-sm wrap-anywhere *:[a]:hover:text-foreground *:[a]:underline *:[a]:underline-offset-[3px]',
);

export const dialogFooterVariants = cva(
  'bg-muted/95 sticky bottom-0 mt-auto -mx-4 flex shrink-0 flex-col-reverse gap-2.5 rounded-b-2xl border-t px-4 py-3 backdrop-blur-sm sm:flex-row sm:justify-end md:-mx-6 md:px-6 md:py-4',
);

export type ZardDialogVariants = VariantProps<typeof dialogVariants>;
