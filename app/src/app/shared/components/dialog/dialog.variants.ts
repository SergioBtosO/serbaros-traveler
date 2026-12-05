import { cva, type VariantProps } from 'class-variance-authority';

export const dialogVariants = cva('bg-popover text-popover-foreground ring-foreground/15 fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-full max-w-[calc(100%-1rem)] -translate-1/2 flex-col gap-4 overflow-y-auto rounded-2xl p-4 text-sm shadow-2xl ring-1 outline-none sm:max-h-[calc(100dvh-2rem)] sm:max-w-[calc(100%-2rem)] sm:gap-5 sm:p-6');

/** Classes of the mask behind a dialog, shared by the declarative form and the service. */
// A marker, so the style decides how dark and how blurred the mask is. The CDK takes one class per entry.
export const DIALOG_BACKDROP_CLASSES = 'bg-black/45 supports-backdrop-filter:backdrop-blur-sm'.split(' ').filter(Boolean);

export const dialogHeaderVariants = cva('flex shrink-0 flex-col gap-2.5');

export const dialogTitleVariants = cva('text-base leading-none font-medium wrap-anywhere font-heading');

export const dialogDescriptionVariants = cva('text-muted-foreground text-sm wrap-anywhere *:[a]:hover:text-foreground *:[a]:underline *:[a]:underline-offset-[3px]');

export const dialogFooterVariants = cva('bg-muted/50 -mx-4 -mb-4 flex shrink-0 flex-col-reverse gap-2.5 rounded-b-2xl border-t px-4 py-3 sm:-mx-6 sm:-mb-6 sm:flex-row sm:justify-end sm:px-6 sm:py-4');

export type ZardDialogVariants = VariantProps<typeof dialogVariants>;
