/**
 * Admin on phones and tablets. Tables become a list of cards below `lg` (no sideways scrolling): the header row
 * is hidden and each cell shows its own label from `data-label`.
 */
export const RTABLE = 'w-full text-left text-sm max-lg:block';
export const RTHEAD = 'max-lg:hidden';
export const RTBODY = 'max-lg:block';
export const RTR = 'max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-3 max-lg:py-4';
/** Cell with a label on phones. */
export const RTD =
  'max-lg:min-w-0 max-lg:p-0 max-lg:break-words max-lg:before:mb-1 max-lg:before:block max-lg:before:font-mono max-lg:before:text-[11px] max-lg:before:text-muted-fg max-lg:before:content-[attr(data-label)]';
/** First cell (the record's name): full width, no label. */
export const RTD_MAIN = 'max-lg:col-span-2 max-lg:min-w-0 max-lg:p-0 max-lg:break-words';

/**
 * Main text of a wrapping row (`flex flex-wrap`) that also holds action buttons: on phones it keeps
 * most of the first line, so the buttons go to the line below instead of squeezing the title.
 */
export const ROW_MAIN = 'min-w-0 flex-1 max-sm:basis-[70%]';
