import type { HTMLAttributes } from 'react';
import { cn } from '@demobench/utils';

/**
 * `aria-hidden` because a skeleton is decorative. The region it fills should
 * carry `aria-busy` so assistive technology hears "loading" once, not a stream
 * of empty boxes.
 */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-muted', className)} {...props} />;
}
