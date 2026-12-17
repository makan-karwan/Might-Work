// Classes for the shadcn Buttons that open the city search and the calendars, so they look like
// the other radix-sera form fields (Input, SelectTrigger): an underline instead of a box, normal
// case text, and a red underline when the field is invalid. The focus colour wins over the red.
export const PICKER_TRIGGER =
  "h-10 w-full justify-between gap-2 border-transparent border-b-input px-0 text-sm font-normal tracking-normal normal-case hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent focus-visible:border-transparent focus-visible:border-b-ring focus-visible:aria-invalid:border-b-ring dark:focus-visible:aria-invalid:border-b-ring focus-visible:ring-0 aria-invalid:border-transparent aria-invalid:border-b-destructive aria-invalid:ring-0 dark:aria-invalid:border-transparent dark:aria-invalid:border-b-destructive/50 dark:aria-invalid:ring-0 data-[empty=true]:text-muted-foreground"
