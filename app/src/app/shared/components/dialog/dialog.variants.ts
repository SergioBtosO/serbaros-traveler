import { cva, type VariantProps } from 'class-variance-authority';

export const dialogVariants = cva(
  'bg-popover text-popover-foreground ring-foreground/15 fixed z-50 flex flex-col gap-4 overflow-y-auto p-4 text-sm shadow-2xl ring-1 outline-none max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[90dvh] max-md:w-full max-md:max-w-none max-md:rounded-t-2xl max-md:rounded-b-none max-md:pb-[calc(1rem+env(safe-area-inset-bottom))] md:top-1/2 md:left-1/2 md:max-h-[calc(100dvh-2rem)] md:w-full md:max-w-[calc(100%-2rem)] md:-translate-1/2 md:gap-5 md:rounded-2xl md:p-6 lg:max-w-[560px]',
);

/** Classes of the mask behind a dialog, shared by the declarative form and the service. */
// A marker, so the style decides how dark and how blurred the mask is. The CDK takes one class per entry.
export const DIALOG_BACKDROP_CLASSES = 'bg-black/45 supports-backdrop-filter:backdrop-blur-sm'
  .split(' ')
  .filter(Boolean);

export const dialogHeaderVariants = cva('flex shrink-0 flex-col gap-2.5');

export const dialogTitleVariants = cva(
  'text-base leading-none font-medium wrap-anywhere font-heading',
);

export const dialogDescriptionVariants = cva(
  'text-muted-foreground text-sm wrap-anywhere *:[a]:hover:text-foreground *:[a]:underline *:[a]:underline-offset-[3px]',
);

export const dialogFooterVariants = cva(
  'bg-muted/50 -mx-4 -mb-4 flex shrink-0 flex-col-reverse gap-2.5 rounded-b-2xl border-t px-4 py-3 sm:-mx-6 sm:-mb-6 sm:flex-row sm:justify-end sm:px-6 sm:py-4',
);

export type ZardDialogVariants = VariantProps<typeof dialogVariants>;
