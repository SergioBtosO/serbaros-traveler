import { cva, type VariantProps } from 'class-variance-authority';

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap touch-manipulation transition-all duration-150 active:scale-[0.97] motion-reduce:active:scale-100 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60 focus-visible:ring-offset-1 focus-visible:ring-offset-background forced-colors:focus-visible:outline forced-colors:focus-visible:outline-2 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 aria-invalid:ring-3 [&_ng-icon:not([class*='size-'])]:[--ng-icon__size:1rem] [&_svg:not([class*='size-'])]:size-4 group/button select-none disabled:pointer-events-none disabled:opacity-35 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      zType: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90 [a]:hover:bg-primary/90',
        destructive:
          'border-rose-500/30 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-400 dark:hover:bg-rose-500/25 focus-visible:ring-rose-500/40',
        outline:
          'border-border/80 bg-background/60 text-foreground hover:border-primary/40 hover:bg-muted/60 hover:text-primary aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:border-primary/50 dark:hover:bg-input/50',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      zSize: {
        default:
          "relative h-10 gap-1.5 rounded-xl px-3.5 text-xs font-semibold md:h-9 lg:h-9 after:content-[''] after:absolute after:-inset-y-1 after:inset-x-0 lg:after:hidden has-data-[icon=inline-end]:pe-3 has-data-[icon=inline-start]:ps-3",
        xs: "relative h-7 gap-1 rounded-full px-2.5 text-xs font-semibold lg:h-6 lg:px-2 after:content-[''] after:absolute after:-inset-2 lg:after:hidden has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2 [&_ng-icon:not([class*='size-'])]:[--ng-icon__size:0.75rem] [&_svg:not([class*='size-'])]:size-3",
        sm: "relative h-9 gap-1.5 rounded-full px-3 text-xs font-semibold md:h-8 lg:h-8 lg:px-2.5 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden has-data-[icon=inline-end]:pe-2.5 has-data-[icon=inline-start]:ps-2.5 [&_ng-icon:not([class*='size-'])]:[--ng-icon__size:0.875rem] [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-12 gap-2 rounded-xl px-4 text-[13px] font-extrabold md:h-11 md:w-auto md:px-5 lg:h-10 lg:px-4 lg:font-bold has-data-[icon=inline-end]:pe-3.5 has-data-[icon=inline-start]:ps-3.5',
        icon: "relative size-9 rounded-xl md:size-8 lg:size-8 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden",
        'icon-xs':
          "relative size-7 rounded-lg lg:size-6 after:content-[''] after:absolute after:-inset-2 lg:after:hidden [&_ng-icon:not([class*='size-'])]:[--ng-icon__size:0.75rem] [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          "relative size-8 rounded-xl lg:size-7 after:content-[''] after:absolute after:-inset-1.5 lg:after:hidden",
        'icon-lg':
          "relative size-11 rounded-xl md:size-10 lg:size-9 after:content-[''] after:absolute after:-inset-1 lg:after:hidden",
      },
      zShape: {
        default: '',
        circle: 'rounded-full',
        square: 'rounded-none',
      },
      zLoading: {
        true: 'opacity-35 pointer-events-none',
      },
      zDisabled: {
        true: 'opacity-35 pointer-events-none',
      },
    },
    defaultVariants: {
      zType: 'default',
      zSize: 'default',
      zShape: 'default',
    },
  },
);
export type ZardButtonShapeVariants = NonNullable<VariantProps<typeof buttonVariants>['zShape']>;
export type ZardButtonSizeVariants = NonNullable<VariantProps<typeof buttonVariants>['zSize']>;
export type ZardButtonTypeVariants = NonNullable<VariantProps<typeof buttonVariants>['zType']>;
