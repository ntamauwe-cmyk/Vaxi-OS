import type { ButtonHTMLAttributes, ElementType, ReactNode } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vaxi-accent focus-visible:ring-offset-2 focus-visible:ring-offset-vaxi-background disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'rounded-[5px] border border-vaxi-accent bg-vaxi-accent text-white shadow-sm hover:bg-vaxi-accent/90',
        secondary: 'rounded-[5px] border border-vaxi-border bg-vaxi-surface text-vaxi-secondaryText hover:bg-vaxi-border/70',
        outline: 'rounded-[5px] border border-vaxi-border bg-transparent text-vaxi-secondaryText hover:border-vaxi-accent/60 hover:bg-vaxi-surface',
        ghost: 'rounded-[5px] bg-transparent text-vaxi-secondaryText hover:bg-vaxi-surface hover:text-white',
        danger: 'rounded-[5px] border border-vaxi-danger/60 bg-vaxi-danger/10 text-vaxi-danger hover:bg-vaxi-danger/20',
      },
      size: {
        sm: 'min-h-8 px-2.5 text-xs',
        md: 'min-h-9 px-3.5 text-sm',
        lg: 'min-h-11 px-5 text-sm',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'size'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    children: ReactNode;
  };

export function Button({ asChild = false, variant, size, className, children, ...props }: ButtonProps) {
  const Component: ElementType = asChild ? Slot : 'button';
  const classes = [buttonVariants({ variant, size }), className].filter(Boolean).join(' ');
  return <Component className={classes} {...props}>{children}</Component>;
}

export { buttonVariants };
